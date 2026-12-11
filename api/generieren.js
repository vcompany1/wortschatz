// POST /api/generieren { eingabe, neu? }
//   → { duplikat, imDeck }                         Karte gibt es schon (keine KI nötig)
//   → { entwurf, hinweis, restHeute, duplikat? }   neuer Entwurf (noch nicht gespeichert)
//   → 429                                           Tageslimit erreicht
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren } from './_lib/github.js';
import { entwurfErstellen } from './_lib/anthropic.js';
import { heuteZuerich, restHeute } from './_lib/heute.js';
import { schluessel } from '../src/lib/text.js';
import { fuerAnsicht } from './_lib/ansicht.js';
import { datei, kartenLesen, deckMitAbos } from './_lib/gruppen.js';

async function duplikatSuchen(wort, wer) {
  const s = schluessel(wort);
  const { alle } = await kartenLesen(wer.gruppe); // eigene Karten der Gruppe + abonnierte
  const k = alle.find((x) => x.schluessel === s);
  return k ? fuerAnsicht(k, wer) : null;
}

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  if (req.method !== 'POST') return fehler(res, 405, 'Nur POST erlaubt.');

  const eingabe = String(req.body?.eingabe ?? '').replace(/\s+/g, ' ').trim();
  if (!eingabe || eingabe.length > 80) return fehler(res, 400, 'Bitte gib ein Wort oder einen kurzen Ausdruck ein (höchstens 80 Zeichen).');
  if (!/\p{L}/u.test(eingabe)) return fehler(res, 400, 'Bitte gib ein Wort ein.');

  const nutzerPfad = datei(wer.gruppe, `nutzer/${wer.slug}.json`);
  const ich = await lesen(nutzerPfad, { frisch: true });
  if (!ich) return fehler(res, 401, 'Bitte melde dich neu an.');
  const { abo } = await kartenLesen(wer.gruppe);
  const meinDeck = deckMitAbos(wer.slug, ich.data.deck ?? [], abo);
  const imDeck = (id) => meinDeck.includes(id);

  // 1. Gibt es die Karte schon? Dann keine KI.
  if (!req.body?.neu) {
    const dup = await duplikatSuchen(eingabe, wer);
    if (dup) return res.status(200).json({ duplikat: dup, imDeck: imDeck(dup.id) });
  }

  // 2. Tageslimit
  const rest = restHeute(ich.data, wer.rolle);
  if (rest === 0) {
    return fehler(res, 429, `Du hast heute schon ${process.env.DAILY_CARD_LIMIT || 20} Karten erstellt. Morgen geht's weiter!`);
  }

  // 3. KI
  let ergebnis;
  try {
    ergebnis = await entwurfErstellen(eingabe, { neu: Boolean(req.body?.neu) });
  } catch (e) {
    console.error(e);
    return fehler(res, 502, 'Die KI hat gerade nicht geantwortet. Bitte versuch es nochmals.');
  }

  // 4. Verbrauch zählen (auch wenn danach ein Duplikat herauskommt – die KI wurde ja benutzt)
  const heute = heuteZuerich();
  if (wer.rolle !== 'lehrerin') {
    await aktualisieren(nutzerPfad, (d) => {
      if (!d) return undefined;
      const n = d.nutzung?.datum === heute ? d.nutzung.anzahl ?? 0 : 0;
      d.nutzung = { datum: heute, anzahl: n + 1 };
      return d;
    }, `KI-Nutzung: ${wer.slug}`);
  }

  // 5. Hat die KI das Wort normalisiert (z. B. «ging» → «gehen») und gibt es das schon?
  const dup = await duplikatSuchen(ergebnis.entwurf.wort, wer);
  const restDanach = rest === null ? null : rest - 1;
  if (dup) return res.status(200).json({ duplikat: dup, imDeck: imDeck(dup.id), restHeute: restDanach });

  return res.status(200).json({ entwurf: ergebnis.entwurf, hinweis: ergebnis.hinweis, restHeute: restDanach });
});

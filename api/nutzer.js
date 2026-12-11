// /api/nutzer (SPEC §5) – immer nur die Personen der eigenen Gruppe.
//   GET                 → { nutzer: [{ name, slug, anzahl }] }
//   GET ?slug=…         → Deck dieser Person (Fortschritt nur für die eigene Person)
//   POST { aktion, id } → eigenes Deck ändern ('hinzufuegen' | 'entfernen')
//   POST { aktion: 'mehrere', ids } → mehrere Karten auf einmal hinzufügen (z. B. ein ganzes Deck übernehmen)
// Abonnierte Karten sind bei der abonnierten Person automatisch im Deck (deckMitAbos).
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren, auflisten } from './_lib/github.js';
import { datei, kartenLesen, deckMitAbos } from './_lib/gruppen.js';
import { slug as zuSlug } from '../src/lib/text.js';
import { restHeute } from './_lib/heute.js';

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  res.setHeader('Cache-Control', 'private, no-store');
  const g = wer.gruppe;
  const pfadVon = (s) => datei(g, `nutzer/${s}.json`);

  if (req.method === 'GET') {
    const gefragt = req.query?.slug ? zuSlug(req.query.slug) : null;
    const { abo } = await kartenLesen(g);

    if (!gefragt) {
      const namen = (await auflisten(datei(g, 'nutzer'))).filter((n) => n.endsWith('.json'));
      const alle = await Promise.all(namen.map((n) => lesen(datei(g, `nutzer/${n}`))));
      const nutzer = alle
        .filter(Boolean)
        .map(({ data }) => ({ name: data.name, slug: data.slug, anzahl: deckMitAbos(data.slug, data.deck, abo).length }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
      return res.status(200).json({ nutzer });
    }

    const d = await lesen(pfadVon(gefragt), { frisch: gefragt === wer.slug });
    if (!d) return fehler(res, 404, 'Diese Person gibt es nicht.');
    const { name, slug } = d.data;
    const deck = deckMitAbos(slug, d.data.deck, abo);
    if (gefragt !== wer.slug) return res.status(200).json({ name, slug, deck });

    return res.status(200).json({
      name, slug, deck,
      fortschritt: d.data.fortschritt ?? {},
      einstellungen: {
        neuProTag: Number(process.env.NEW_CARDS_PER_DAY) || 10,
        kartenProTag: wer.rolle === 'lehrerin' ? null : Number(process.env.DAILY_CARD_LIMIT) || 20,
      },
      restHeute: restHeute(d.data, wer.rolle),
    });
  }

  if (req.method !== 'POST') return fehler(res, 405, 'Methode nicht erlaubt.');

  const { alle, abo } = await kartenLesen(g);
  const vorhanden = new Set(alle.map((k) => k.id));
  const mitAbos = (deck) => deckMitAbos(wer.slug, deck, abo);

  if (req.body?.aktion === 'mehrere') {
    const ids = req.body.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 2000 || ids.some((x) => typeof x !== 'string')) {
      return fehler(res, 400, 'Ungültige Anfrage.');
    }
    const gueltig = [...new Set(ids)].filter((x) => vorhanden.has(x));
    let fehlt = false;
    let hinzugefuegt = 0;
    const neu = await aktualisieren(pfadVon(wer.slug), (data) => {
      if (!data) { fehlt = true; return undefined; }
      const deck = data.deck ?? [];
      const drin = new Set(mitAbos(deck));
      const dazu = gueltig.filter((x) => !drin.has(x));
      hinzugefuegt = dazu.length;
      if (!dazu.length) return undefined;
      data.deck = [...deck, ...dazu];
      return data;
    }, `Deck ${wer.slug}: + ${gueltig.length} Karten`);
    if (fehlt) return fehler(res, 401, 'Bitte melde dich neu an.');
    return res.status(200).json({ deck: mitAbos(neu.deck ?? []), hinzugefuegt });
  }

  const { aktion, id } = req.body ?? {};
  if (!['hinzufuegen', 'entfernen'].includes(aktion) || typeof id !== 'string') {
    return fehler(res, 400, 'Ungültige Anfrage.');
  }
  if (aktion === 'hinzufuegen' && !vorhanden.has(id)) return fehler(res, 404, 'Diese Karte gibt es nicht mehr.');
  let fehlt = false;
  const neu = await aktualisieren(pfadVon(wer.slug), (data) => {
    if (!data) { fehlt = true; return undefined; }
    const deck = data.deck ?? [];
    const drin = deck.includes(id);
    if (aktion === 'hinzufuegen' && drin) return undefined;
    if (aktion === 'entfernen' && !drin) return undefined;
    data.deck = aktion === 'hinzufuegen' ? [...deck, id] : deck.filter((x) => x !== id);
    return data;
  }, `Deck ${wer.slug}: ${aktion === 'hinzufuegen' ? '+' : '−'} ${id}`);
  if (fehlt) return fehler(res, 401, 'Bitte melde dich neu an.');
  return res.status(200).json({ deck: mitAbos(neu.deck ?? []) });
});

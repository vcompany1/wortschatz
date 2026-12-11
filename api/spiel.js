// /api/spiel (docs/SPIEL.md)
//   GET  ?deck=&modus=                                   → Ranglisten (Deck: Woche + Allzeit, Gesamtwertung, Klassenziel)
//   POST { deck, modus, antworten:[{id,typ,gewaehlt,ms}] } → Ergebnis prüfen, Rekorde speichern, Rang zurückgeben
// deck: 'alle' | 'mein' | slug einer Person («Deck von …»). «mein» zählt nur für die Gesamtwertung.
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren, auflisten } from './_lib/github.js';
import { heuteZuerich } from './_lib/heute.js';
import { MODI, TYPEN, auswerten, kalenderwoche, besser } from '../src/lib/spiel.js';
import { slug as zuSlug } from '../src/lib/text.js';
import { datei, kartenLesen, deckMitAbos } from './_lib/gruppen.js';

export const KLASSENZIEL = 1000; // Standard: richtige Antworten pro Woche, alle zusammen (pro Gruppe einstellbar)

const rekordSchluessel = (deck, modus) => `${deck}|${modus}`;

async function alleNutzer(gruppe) {
  const namen = (await auflisten(datei(gruppe, 'nutzer'))).filter((n) => n.endsWith('.json'));
  return (await Promise.all(namen.map((n) => lesen(datei(gruppe, `nutzer/${n}`))))).filter(Boolean).map((d) => d.data);
}

/** Wochenwerte gelten nur, wenn sie aus der aktuellen Woche stammen. */
const wochenSpiel = (n, kw) => (n.spiel?.woche === kw ? n.spiel : null);

export function ranglisten(nutzer, deck, modus, kw, ziel = KLASSENZIEL) {
  const key = rekordSchluessel(deck, modus);
  // Die Spielzeit bleibt privat: sie entscheidet nur bei Punktgleichstand und wird nicht mitgeschickt.
  const zeile = (n, r) => r && { name: n.name, slug: n.slug, punkte: r.punkte, richtig: r.richtig, fragen: r.fragen, _zeit: r.zeitMs };
  const sortieren = (a, b) => b.punkte - a.punkte || a._zeit - b._zeit;
  const ohneZeit = ({ _zeit, ...rest }) => rest;

  const deckListen = deck === 'mein' ? null : {
    woche: nutzer.map((n) => { const r = n.spiel?.rekorde?.[key]?.woche; return r?.kw === kw ? zeile(n, r) : null; })
      .filter(Boolean).sort(sortieren).map(ohneZeit),
    allzeit: nutzer.map((n) => zeile(n, n.spiel?.rekorde?.[key]?.allzeit)).filter(Boolean).sort(sortieren).map(ohneZeit),
  };
  // Alle Angemeldeten erscheinen, auch wer noch nicht gespielt hat (dann am Ende, ohne Punkte).
  const nachName = (a, b) => a.name.localeCompare(b.name, 'de');
  if (deckListen) {
    for (const z of ['woche', 'allzeit']) {
      const drin = new Set(deckListen[z].map((x) => x.slug));
      deckListen[`${z}Ohne`] = nutzer.filter((n) => !drin.has(n.slug)).map((n) => ({ name: n.name, slug: n.slug })).sort(nachName);
    }
  }

  const alle = nutzer.map((n) => { const s = wochenSpiel(n, kw); return { name: n.name, slug: n.slug, richtig: s?.richtigWoche ?? 0, runden: s?.rundenWoche ?? 0 }; });
  const gesamt = alle.filter((x) => x.runden > 0).sort((a, b) => b.richtig - a.richtig || a.runden - b.runden);
  const gesamtOhne = alle.filter((x) => x.runden === 0).map(({ name, slug }) => ({ name, slug })).sort(nachName);

  const klasse = { richtig: gesamt.reduce((s, x) => s + x.richtig, 0), ziel };
  return { deck: deckListen, gesamt, gesamtOhne, klasse };
}

async function deckIds(deck, wer, abo) {
  if (deck === 'alle') return null; // alle Karten erlaubt
  const s = deck === 'mein' ? wer.slug : deck;
  const n = await lesen(datei(wer.gruppe, `nutzer/${s}.json`));
  return n ? new Set(deckMitAbos(s, n.data.deck ?? [], abo)) : undefined;
}

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  res.setHeader('Cache-Control', 'private, no-store');
  const kw = kalenderwoche(heuteZuerich());

  const deckRoh = String((req.method === 'GET' ? req.query?.deck : req.body?.deck) ?? 'alle');
  const deck = deckRoh === 'alle' || deckRoh === 'mein' ? deckRoh : zuSlug(deckRoh);
  const modus = String((req.method === 'GET' ? req.query?.modus : req.body?.modus) ?? 'runde');
  if (!MODI[modus]) return fehler(res, 400, 'Unbekannter Spielmodus.');

  // ---------- GET: Ranglisten ----------
  if (req.method === 'GET') {
    const nutzer = await alleNutzer(wer.gruppe);
    const ich = nutzer.find((n) => n.slug === wer.slug);
    const r = ich?.spiel?.rekorde?.[rekordSchluessel(deck, modus)];
    return res.status(200).json({
      woche: kw,
      ...ranglisten(nutzer, deck, modus, kw, wer.gruppe.ziel),
      ich: { rekordWoche: r?.woche?.kw === kw ? r.woche : null, rekordAllzeit: r?.allzeit ?? null },
    });
  }

  if (req.method !== 'POST') return fehler(res, 405, 'Methode nicht erlaubt.');

  // ---------- POST: Ergebnis ----------
  const antworten = req.body?.antworten;
  const max = modus === 'runde' ? MODI.runde.fragen : 120;
  if (!Array.isArray(antworten) || antworten.length === 0 || antworten.length > max) return fehler(res, 400, 'Ungültiges Spiel.');
  const sauber = [];
  for (const a of antworten) {
    if (!a || typeof a.id !== 'string' || !TYPEN[a.typ] || typeof a.gewaehlt !== 'string') return fehler(res, 400, 'Ungültiges Spiel.');
    sauber.push({ id: a.id, typ: a.typ, gewaehlt: a.gewaehlt, ms: Math.min(60000, Math.max(250, Number(a.ms) || 0)) });
  }
  if (modus === 'sprint' && sauber.reduce((s, a) => s + a.ms, 0) > (MODI.sprint.sekunden + 10) * 1000) {
    return fehler(res, 400, 'Der Sprint dauert höchstens 60 Sekunden.');
  }

  const { alle, abo } = await kartenLesen(wer.gruppe);
  const erlaubt = await deckIds(deck, wer, abo);
  if (erlaubt === undefined) return fehler(res, 404, 'Dieses Deck gibt es nicht.');
  if (erlaubt && sauber.some((a) => !erlaubt.has(a.id))) return fehler(res, 400, 'Diese Karten gehören nicht zu diesem Deck.');

  const karten = new Map(alle.map((k) => [k.id, k]));
  const ergebnis = auswerten(sauber, (id) => karten.get(id), modus);
  const kurz = { punkte: ergebnis.punkte, richtig: ergebnis.richtig, fragen: ergebnis.fragen, zeitMs: ergebnis.zeitMs, am: heuteZuerich() };

  let neuWoche = false, neuAllzeit = false, fehlt = false;
  await aktualisieren(datei(wer.gruppe, `nutzer/${wer.slug}.json`), (d) => {
    if (!d) { fehlt = true; return undefined; }
    const s = d.spiel?.woche === kw ? d.spiel : { ...(d.spiel ?? {}), woche: kw, richtigWoche: 0, rundenWoche: 0 };
    s.rekorde = s.rekorde ?? {};
    s.richtigWoche = (s.richtigWoche ?? 0) + ergebnis.richtig;
    s.rundenWoche = (s.rundenWoche ?? 0) + 1;
    const key = rekordSchluessel(deck, modus);
    const r = s.rekorde[key] ?? {};
    const bisherWoche = r.woche?.kw === kw ? r.woche : null;
    neuWoche = besser(kurz, bisherWoche);
    neuAllzeit = besser(kurz, r.allzeit);
    if (neuWoche) r.woche = { ...kurz, kw };
    if (neuAllzeit) r.allzeit = kurz;
    s.rekorde[key] = r;
    d.spiel = s;
    return d;
  }, `Spiel: ${wer.slug} (${modus}, ${deck}) ${ergebnis.punkte} P.`);
  if (fehlt) return fehler(res, 401, 'Bitte melde dich neu an.');

  const listen = ranglisten(await alleNutzer(wer.gruppe), deck, modus, kw, wer.gruppe.ziel);
  const rang = listen.deck ? listen.deck.woche.findIndex((z) => z.slug === wer.slug) + 1 || null : null;

  return res.status(200).json({
    ergebnis: { ...kurz, einzeln: ergebnis.einzeln.map(({ id, typ, gewaehlt, richtig, punkte }) => ({ id, typ, gewaehlt, richtig, punkte })) },
    neuerRekordWoche: neuWoche,
    neuerRekordAllzeit: neuAllzeit,
    rangWoche: rang,
    teilnehmerWoche: listen.deck?.woche.length ?? null,
  });
});

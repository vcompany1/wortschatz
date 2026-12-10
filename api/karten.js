// /api/karten (SPEC §5)
//   GET                 → { karten }
//   POST { karte }      → neue Karte speichern (+ ins eigene Deck). 409 mit { duplikat } wenn es sie schon gibt.
//   PUT ?id= { karte }  → bearbeiten (wer sie erstellt hat, oder Lehrperson)
//   DELETE ?id=         → löschen (Regeln SPEC §3)
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren, auflisten } from './_lib/github.js';
import { fuerAnsicht } from './_lib/ansicht.js';
import { karteBereinigen } from '../src/lib/karte.js';
import { schluessel, slug } from '../src/lib/text.js';
import { heuteZuerich } from './_lib/heute.js';

export { fuerAnsicht };

const leer = { version: 1, karten: [] };

function eindeutigeId(basis, vorhandene) {
  const ids = new Set(vorhandene.map((k) => k.id));
  let id = slug(basis) || 'karte';
  for (let i = 2; ids.has(id); i++) id = `${slug(basis)}-${i}`;
  return id;
}

async function deckAendern(nutzerSlug, aendern, nachricht) {
  return aktualisieren(`nutzer/${nutzerSlug}.json`, (d) => {
    if (!d) return undefined;
    const neu = aendern(d.deck ?? []);
    if (neu === undefined) return undefined;
    d.deck = neu;
    return d;
  }, nachricht);
}

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  res.setHeader('Cache-Control', 'private, no-store');

  // ---------- GET ----------
  if (req.method === 'GET') {
    const datei = await lesen('karten.json');
    const karten = (datei?.data?.karten ?? []).map((k) => fuerAnsicht(k, wer));
    return res.status(200).json({ karten });
  }

  const heute = heuteZuerich();

  // ---------- POST: neue Karte ----------
  if (req.method === 'POST') {
    const { karte, fehler: f } = karteBereinigen(req.body?.karte);
    if (f) return fehler(res, 400, f);
    const s = schluessel(karte.wort);

    let duplikat = null;
    let gespeichert = null;
    await aktualisieren('karten.json', (daten) => {
      const d = daten ?? structuredClone(leer);
      duplikat = d.karten.find((k) => k.schluessel === s) ?? null;
      if (duplikat) return undefined;
      gespeichert = { id: eindeutigeId(s, d.karten), schluessel: s, ...karte, erstelltVon: wer.slug, erstelltAm: heute, geaendertAm: heute };
      d.karten.push(gespeichert);
      return d;
    }, `Karte: ${karte.wort} (${wer.slug})`);

    if (duplikat) return res.status(409).json({ fehler: 'Diese Karte gibt es schon.', duplikat: fuerAnsicht(duplikat, wer) });

    await deckAendern(wer.slug, (deck) => (deck.includes(gespeichert.id) ? undefined : [...deck, gespeichert.id]),
      `Deck ${wer.slug}: + ${gespeichert.id}`);
    return res.status(201).json({ karte: fuerAnsicht(gespeichert, wer) });
  }

  const id = String(req.query?.id ?? '');
  if (!id) return fehler(res, 400, 'Welche Karte?');

  // ---------- PUT: bearbeiten ----------
  if (req.method === 'PUT') {
    const { karte, fehler: f } = karteBereinigen(req.body?.karte);
    if (f) return fehler(res, 400, f);
    const s = schluessel(karte.wort);

    let problem = null;
    let neu = null;
    await aktualisieren('karten.json', (daten) => {
      problem = null;
      const alt = daten?.karten.find((k) => k.id === id);
      if (!alt) { problem = [404, 'Diese Karte gibt es nicht mehr.']; return undefined; }
      if (alt.erstelltVon !== wer.slug && wer.rolle !== 'lehrerin') { problem = [403, 'Du kannst nur deine eigenen Karten bearbeiten.']; return undefined; }
      if (daten.karten.some((k) => k.id !== id && k.schluessel === s)) { problem = [409, 'Eine Karte mit diesem Wort gibt es schon.']; return undefined; }
      neu = { ...alt, ...karte, schluessel: s, geaendertAm: heute };
      daten.karten = daten.karten.map((k) => (k.id === id ? neu : k));
      return daten;
    }, `Karte bearbeitet: ${karte.wort} (${wer.slug})`);

    if (problem) return fehler(res, ...problem);
    return res.status(200).json({ karte: fuerAnsicht(neu, wer) });
  }

  // ---------- DELETE ----------
  if (req.method === 'DELETE') {
    const daten = (await lesen('karten.json', { frisch: true }))?.data;
    const karte = daten?.karten.find((k) => k.id === id);
    if (!karte) return fehler(res, 404, 'Diese Karte gibt es nicht mehr.');
    const istLehrerin = wer.rolle === 'lehrerin';
    if (karte.erstelltVon !== wer.slug && !istLehrerin) return fehler(res, 403, 'Du kannst nur deine eigenen Karten löschen.');

    // Haben andere die Karte im Deck? Dann löscht eine Lernende sie nur aus ihrem eigenen Deck.
    if (!istLehrerin) {
      const namen = (await auflisten('nutzer')).filter((n) => n.endsWith('.json') && n !== `${wer.slug}.json`);
      const andere = await Promise.all(namen.map((n) => lesen(`nutzer/${n}`)));
      if (andere.some((n) => n?.data?.deck?.includes(id))) {
        await deckAendern(wer.slug, (deck) => (deck.includes(id) ? deck.filter((x) => x !== id) : undefined), `Deck ${wer.slug}: − ${id}`);
        return res.status(200).json({ geloescht: false, ausDeckEntfernt: true });
      }
    }

    await aktualisieren('karten.json', (d) => {
      if (!d?.karten.some((k) => k.id === id)) return undefined;
      d.karten = d.karten.filter((k) => k.id !== id);
      return d;
    }, `Karte gelöscht: ${karte.wort} (${wer.slug})`);
    await deckAendern(wer.slug, (deck) => (deck.includes(id) ? deck.filter((x) => x !== id) : undefined), `Deck ${wer.slug}: − ${id}`);
    return res.status(200).json({ geloescht: true });
  }

  return fehler(res, 405, 'Methode nicht erlaubt.');
});

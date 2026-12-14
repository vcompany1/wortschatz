// /api/karten (SPEC §5)
//   GET                 → { karten }
//   POST { karte }      → neue Karte speichern (+ ins eigene Deck). 409 mit { duplikat } wenn es sie schon gibt.
//   PUT ?id= { karte }  → bearbeiten (wer sie erstellt hat, oder Lehrperson)
//   DELETE ?id=         → löschen (Regeln SPEC §3)
// Alles innerhalb der Gruppe des PINs. Abonnierte Karten (Id mit «~») kann man hier nur lesen.
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren, auflisten } from './_lib/github.js';
import { fuerAnsicht } from './_lib/ansicht.js';
import { karteBereinigen } from '../src/lib/karte.js';
import { schluessel, slug } from '../src/lib/text.js';
import { heuteZuerich } from './_lib/heute.js';
import { datei, kartenLesen, istAbo } from './_lib/gruppen.js';

export { fuerAnsicht };

const leer = { version: 1, karten: [] };

function eindeutigeId(basis, vorhandene) {
  const ids = new Set(vorhandene.map((k) => k.id));
  let id = slug(basis) || 'karte';
  for (let i = 2; ids.has(id); i++) id = `${slug(basis)}-${i}`;
  return id;
}

const ABO_TEXT = 'Diese Karte kommt aus einem abonnierten Deck. Hier kannst du sie nur lernen.';

async function deckAendern(gruppe, nutzerSlug, aendern, nachricht) {
  return aktualisieren(datei(gruppe, `nutzer/${nutzerSlug}.json`), (d) => {
    if (!d) return undefined;
    const neu = aendern(d.deck ?? []);
    if (neu === undefined) return undefined;
    d.deck = neu;
    return d;
  }, nachricht);
}

export default sicher(async (req, res) => {
  // Lesen geht auch ohne Namen (Schnupperrunde per Link); alles andere braucht eine angemeldete Person.
  const wer = await anmeldung(req, res, { gastErlaubt: req.method === 'GET' });
  if (!wer) return;
  res.setHeader('Cache-Control', 'private, no-store');

  // ---------- GET ----------
  if (req.method === 'GET') {
    const { alle } = await kartenLesen(wer.gruppe);
    const karten = alle.map((k) => fuerAnsicht(k, wer));
    return res.status(200).json({ karten });
  }

  const heute = heuteZuerich();

  // ---------- POST: neue Karte ----------
  if (req.method === 'POST') {
    const { karte, fehler: f } = karteBereinigen(req.body?.karte);
    if (f) return fehler(res, 400, f);
    const s = schluessel(karte.wort);

    const kartenPfad = datei(wer.gruppe, 'karten.json');
    let duplikat = (await kartenLesen(wer.gruppe)).abo.find((k) => k.schluessel === s) ?? null;
    let gespeichert = null;
    if (!duplikat) await aktualisieren(kartenPfad, (daten) => {
      const d = daten ?? structuredClone(leer);
      duplikat = d.karten.find((k) => k.schluessel === s) ?? null;
      if (duplikat) return undefined;
      gespeichert = { id: eindeutigeId(s, d.karten), schluessel: s, ...karte, erstelltVon: wer.slug, erstelltAm: heute, geaendertAm: heute };
      d.karten.push(gespeichert);
      return d;
    }, `Karte: ${karte.wort} (${wer.slug})`);

    if (duplikat) return res.status(409).json({ fehler: 'Diese Karte gibt es schon.', duplikat: fuerAnsicht(duplikat, wer) });

    await deckAendern(wer.gruppe, wer.slug, (deck) => (deck.includes(gespeichert.id) ? undefined : [...deck, gespeichert.id]),
      `Deck ${wer.slug}: + ${gespeichert.id}`);
    return res.status(201).json({ karte: fuerAnsicht(gespeichert, wer) });
  }

  const id = String(req.query?.id ?? '');
  if (!id) return fehler(res, 400, 'Welche Karte?');
  if (istAbo(id)) return fehler(res, 403, ABO_TEXT);
  const kartenPfad = datei(wer.gruppe, 'karten.json');

  // ---------- PUT: bearbeiten ----------
  if (req.method === 'PUT') {
    const { karte, fehler: f } = karteBereinigen(req.body?.karte);
    if (f) return fehler(res, 400, f);
    const s = schluessel(karte.wort);

    let problem = null;
    let neu = null;
    const abo = (await kartenLesen(wer.gruppe)).abo;
    if (abo.some((k) => k.schluessel === s)) return fehler(res, 409, 'Eine Karte mit diesem Wort gibt es schon.');
    await aktualisieren(kartenPfad, (daten) => {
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
    const daten = (await lesen(kartenPfad, { frisch: true }))?.data;
    const karte = daten?.karten.find((k) => k.id === id);
    if (!karte) return fehler(res, 404, 'Diese Karte gibt es nicht mehr.');
    const istLehrerin = wer.rolle === 'lehrerin';
    if (karte.erstelltVon !== wer.slug && !istLehrerin) return fehler(res, 403, 'Du kannst nur deine eigenen Karten löschen.');

    // Haben andere die Karte im Deck? Dann löscht eine Lernende sie nur aus ihrem eigenen Deck.
    if (!istLehrerin) {
      const namen = (await auflisten(datei(wer.gruppe, 'nutzer'))).filter((n) => n.endsWith('.json') && n !== `${wer.slug}.json`);
      const andere = await Promise.all(namen.map((n) => lesen(datei(wer.gruppe, `nutzer/${n}`))));
      if (andere.some((n) => n?.data?.deck?.includes(id))) {
        await deckAendern(wer.gruppe, wer.slug, (deck) => (deck.includes(id) ? deck.filter((x) => x !== id) : undefined), `Deck ${wer.slug}: − ${id}`);
        return res.status(200).json({ geloescht: false, ausDeckEntfernt: true });
      }
    }

    await aktualisieren(kartenPfad, (d) => {
      if (!d?.karten.some((k) => k.id === id)) return undefined;
      d.karten = d.karten.filter((k) => k.id !== id);
      return d;
    }, `Karte gelöscht: ${karte.wort} (${wer.slug})`);
    await deckAendern(wer.gruppe, wer.slug, (deck) => (deck.includes(id) ? deck.filter((x) => x !== id) : undefined), `Deck ${wer.slug}: − ${id}`);
    return res.status(200).json({ geloescht: true });
  }

  return fehler(res, 405, 'Methode nicht erlaubt.');
});

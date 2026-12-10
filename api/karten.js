// /api/karten (SPEC §5). Schritt 1: nur GET. POST/PUT/DELETE kommen in Schritt 2.
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen } from './_lib/github.js';

/** Für Lernende: erstelltVon entfernen und stattdessen «eigene» setzen (SPEC §3). */
export function fuerAnsicht(karte, { rolle, slug }) {
  const { erstelltVon, ...rest } = karte;
  const sicht = { ...rest, eigene: erstelltVon === slug };
  if (rolle === 'lehrerin') sicht.erstelltVon = erstelltVon;
  return sicht;
}

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;

  if (req.method === 'GET') {
    const datei = await lesen('karten.json');
    const karten = (datei?.data?.karten ?? []).map((k) => fuerAnsicht(k, wer));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json({ karten });
  }

  return fehler(res, 501, 'Diese Funktion kommt bald.');
});

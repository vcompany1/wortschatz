// POST /api/fortschritt { updates: { id: zustand } } → in die eigene Datei mischen (SPEC §4.4).
// Pro Karte gewinnt der Zustand mit dem neueren ts.
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { aktualisieren } from './_lib/github.js';
import { datei } from './_lib/gruppen.js';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const BEWERTUNGEN = ['schwer', 'mittel', 'leicht'];

function gueltig(z) {
  return z && typeof z === 'object'
    && Number.isFinite(z.intervall) && z.intervall >= 0 && z.intervall < 100000
    && Number.isFinite(z.ease) && z.ease >= 1 && z.ease <= 4
    && DATUM.test(z.faellig) && DATUM.test(z.letzte) && DATUM.test(z.erstmals)
    && Number.isInteger(z.wiederholungen) && z.wiederholungen >= 0
    && BEWERTUNGEN.includes(z.bewertung)
    && Number.isFinite(z.ts);
}

export function mischen(alt = {}, updates = {}) {
  const neu = { ...alt };
  let geaendert = 0;
  for (const [id, z] of Object.entries(updates)) {
    if (!gueltig(z)) continue;
    if (!neu[id] || (neu[id].ts ?? 0) < z.ts) {
      const { intervall, ease, faellig, wiederholungen, letzte, erstmals, bewertung, ts } = z;
      neu[id] = { intervall, ease, faellig, wiederholungen, letzte, erstmals, bewertung, ts };
      geaendert++;
    }
  }
  return { neu, geaendert };
}

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  if (req.method !== 'POST') return fehler(res, 405, 'Nur POST erlaubt.');

  const updates = req.body?.updates;
  if (!updates || typeof updates !== 'object' || Object.keys(updates).length > 1000) {
    return fehler(res, 400, 'Ungültige Anfrage.');
  }

  let fehlt = false;
  let anzahl = 0;
  await aktualisieren(datei(wer.gruppe, `nutzer/${wer.slug}.json`), (data) => {
    if (!data) { fehlt = true; return undefined; }
    const { neu, geaendert } = mischen(data.fortschritt, updates);
    anzahl = geaendert;
    if (!geaendert) return undefined;
    data.fortschritt = neu;
    return data;
  }, `Fortschritt: ${wer.slug}`);

  if (fehlt) return fehler(res, 401, 'Bitte melde dich neu an.');
  return res.status(200).json({ gespeichert: anzahl });
});

// PIN-Prüfung und Rollen (SPEC §3). Die Rolle wird bei JEDER Anfrage aus dem PIN berechnet.
// Der PIN bestimmt auch die Gruppe (api/_lib/gruppen.js).
import { slug } from '../../src/lib/text.js';
import { anmeldungAusPin } from './gruppen.js';

export { anmeldungAusPin };

const warten = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bei falschem PIN 1 s warten, damit Raten mühsam wird. */
export async function falscherPin(res) {
  await warten(1000);
  return fehler(res, 401, 'Der PIN ist falsch.');
}

/**
 * Prüft x-pin und x-nutzer. Gibt { rolle, slug, gruppe } zurück,
 * oder schickt selbst eine Fehlerantwort und gibt null zurück.
 * gastErlaubt: nur mit PIN, noch ohne Namen (Schnupperrunde, SPIEL.md) → slug null, nur lesen.
 */
export async function anmeldung(req, res, { gastErlaubt = false } = {}) {
  const a = await anmeldungAusPin(req.headers['x-pin']);
  if (!a) { await falscherPin(res); return null; }
  const nutzer = slug(decodeURIComponent(String(req.headers['x-nutzer'] ?? '')));
  if (!nutzer && gastErlaubt) return { rolle: 'gast', gruppe: a.gruppe, slug: null };
  if (!nutzer) { fehler(res, 401, 'Bitte melde dich neu an.'); return null; }
  return { rolle: a.rolle, gruppe: a.gruppe, slug: nutzer };
}

export function fehler(res, status, text) {
  res.status(status).json({ fehler: text });
  return null;
}

/** Fängt unerwartete Fehler ab und antwortet auf Deutsch. */
export function sicher(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) fehler(res, 500, 'Da ist etwas schiefgelaufen. Bitte versuch es nochmals.');
    }
  };
}

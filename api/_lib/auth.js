// PIN-Prüfung und Rollen (SPEC §3). Die Rolle wird bei JEDER Anfrage aus dem PIN berechnet.
import { slug } from '../../src/lib/text.js';

export function rolleAusPin(pin) {
  const p = String(pin ?? '').trim();
  if (!p) return null;
  if (process.env.TEACHER_PIN && p === String(process.env.TEACHER_PIN).trim()) return 'lehrerin';
  if (process.env.CLASS_PIN && p === String(process.env.CLASS_PIN).trim()) return 'schueler';
  return null;
}

const warten = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bei falschem PIN 1 s warten, damit Raten mühsam wird. */
export async function falscherPin(res) {
  await warten(1000);
  return fehler(res, 401, 'Der PIN ist falsch.');
}

/**
 * Prüft x-pin und x-nutzer. Gibt { rolle, slug } zurück,
 * oder schickt selbst eine Fehlerantwort und gibt null zurück.
 */
export async function anmeldung(req, res) {
  const rolle = rolleAusPin(req.headers['x-pin']);
  if (!rolle) { await falscherPin(res); return null; }
  const nutzer = slug(decodeURIComponent(String(req.headers['x-nutzer'] ?? '')));
  if (!nutzer) { fehler(res, 401, 'Bitte melde dich neu an.'); return null; }
  return { rolle, slug: nutzer };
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

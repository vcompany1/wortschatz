// Bewertungen sofort lokal speichern und gesammelt an den Server schicken (SPEC §4.4).
// So entstehen nicht hunderte Commits pro Tag, und kurze Verbindungsabbrüche schaden nicht.
import { api } from '../api.js';

const schluessel = (slug) => `wortschatz.ausstehend.${slug}`;

export function ausstehendLaden(slug) {
  try { return JSON.parse(localStorage.getItem(schluessel(slug)) || '{}'); } catch { return {}; }
}

function speichern(slug, daten) {
  try { localStorage.setItem(schluessel(slug), JSON.stringify(daten)); } catch { /* egal */ }
}

export function merken(slug, id, zustand) {
  const a = ausstehendLaden(slug);
  a[id] = zustand;
  speichern(slug, a);
  return Object.keys(a).length;
}

let laeuft = false;

/** Schickt alle ausstehenden Bewertungen. Entfernt nur, was inzwischen nicht neuer geworden ist. */
export async function senden(slug, { keepalive = false } = {}) {
  if (laeuft) return;
  const paket = ausstehendLaden(slug);
  if (!Object.keys(paket).length) return;
  laeuft = true;
  try {
    await api.fortschritt(paket, { keepalive });
    const jetzt = ausstehendLaden(slug);
    for (const [id, z] of Object.entries(paket)) {
      if (jetzt[id]?.ts === z.ts) delete jetzt[id];
    }
    speichern(slug, jetzt);
  } catch {
    // Bleibt lokal gespeichert und wird beim nächsten Mal mitgeschickt.
  } finally {
    laeuft = false;
  }
}

/** Server-Fortschritt + lokal ausstehende Bewertungen (neuerer ts gewinnt). */
export function zusammenfuehren(server = {}, lokal = {}) {
  const out = { ...server };
  for (const [id, z] of Object.entries(lokal)) {
    if (!out[id] || (out[id].ts ?? 0) < z.ts) out[id] = z;
  }
  return out;
}

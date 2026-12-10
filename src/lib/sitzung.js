// Anmeldung im Browser merken (localStorage kann fehlen oder blockiert sein).
const SCHLUESSEL = 'wortschatz.sitzung';

export function sitzungLaden() {
  try {
    const s = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null');
    return s && s.pin && s.slug ? s : null;
  } catch {
    return null;
  }
}

export function sitzungSpeichern(s) {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(s)); } catch { /* egal */ }
}

export function sitzungLoeschen() {
  try { localStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

// Alle Aufrufe an /api laufen hier durch. Das Frontend spricht nie direkt mit GitHub oder Anthropic.

export class ApiFehler extends Error {
  constructor(text, status) {
    super(text);
    this.status = status;
  }
}

let sitzung = null;
let beiAbmeldung = () => {};

export function apiKonfigurieren({ aktuelleSitzung, abmelden }) {
  sitzung = aktuelleSitzung;
  beiAbmeldung = abmelden;
}

// als: eine andere Sitzung als die aktuelle (z. B. direkt nach der Schnupperrunde);
// gastPin: nur der PIN, noch ohne Namen (nur Karten lesen).
async function anfrage(pfad, { method = 'GET', body, keepalive = false, als = null, gastPin = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const s = als ?? (gastPin ? null : sitzung);
  if (s) {
    headers['x-pin'] = s.pin;
    headers['x-nutzer'] = encodeURIComponent(s.slug);
  } else if (gastPin) {
    headers['x-pin'] = gastPin;
  }
  let res;
  try {
    res = await fetch(pfad, { method, headers, body: body ? JSON.stringify(body) : undefined, keepalive });
  } catch {
    throw new ApiFehler('Keine Verbindung. Bist du online?', 0);
  }
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && sitzung && s === sitzung) beiAbmeldung();
    const fehler = new ApiFehler(daten.fehler || 'Da ist etwas schiefgelaufen.', res.status);
    fehler.daten = daten;
    throw fehler;
  }
  return daten;
}

export const api = {
  login: (pin, name, bestaetigt = false) => anfrage('/api/login', { method: 'POST', body: { pin, name, bestaetigt } }),
  karten: () => anfrage('/api/karten'),
  generieren: (eingabe, neu = false) => anfrage('/api/generieren', { method: 'POST', body: { eingabe, neu } }),
  karteSpeichern: (karte) => anfrage('/api/karten', { method: 'POST', body: { karte } }),
  karteAendern: (id, karte) => anfrage(`/api/karten?id=${encodeURIComponent(id)}`, { method: 'PUT', body: { karte } }),
  karteLoeschen: (id) => anfrage(`/api/karten?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
  nutzerListe: () => anfrage('/api/nutzer'),
  nutzer: (slug) => anfrage(`/api/nutzer?slug=${encodeURIComponent(slug)}`),
  deck: (aktion, id) => anfrage('/api/nutzer', { method: 'POST', body: { aktion, id } }),
  deckMehrere: (ids) => anfrage('/api/nutzer', { method: 'POST', body: { aktion: 'mehrere', ids } }),
  rangliste: (deck, modus) => anfrage(`/api/spiel?deck=${encodeURIComponent(deck)}&modus=${modus}`),
  spielErgebnis: (deck, modus, antworten, als = null) => anfrage('/api/spiel', { method: 'POST', body: { deck, modus, antworten }, als }),
  gastKarten: (pin) => anfrage('/api/karten', { gastPin: pin }),
  fortschritt: (updates, { keepalive = false } = {}) =>
    anfrage('/api/fortschritt', { method: 'POST', body: { updates }, keepalive }),
};

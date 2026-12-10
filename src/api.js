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

async function anfrage(pfad, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (sitzung) {
    headers['x-pin'] = sitzung.pin;
    headers['x-nutzer'] = encodeURIComponent(sitzung.slug);
  }
  let res;
  try {
    res = await fetch(pfad, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiFehler('Keine Verbindung. Bist du online?', 0);
  }
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && sitzung) beiAbmeldung();
    throw new ApiFehler(daten.fehler || 'Da ist etwas schiefgelaufen.', res.status);
  }
  return daten;
}

export const api = {
  login: (pin, name, bestaetigt = false) => anfrage('/api/login', { method: 'POST', body: { pin, name, bestaetigt } }),
  karten: () => anfrage('/api/karten'),
};

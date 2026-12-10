// Datum in Basel (für das Tageslimit), unabhängig von der Server-Zeitzone.
export function heuteZuerich(datum = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(datum);
}

/** Wie viele KI-Karten darf diese Person heute noch erstellen? null = unbegrenzt. */
export function restHeute(nutzerDaten, rolle) {
  if (rolle === 'lehrerin') return null;
  const limit = Number(process.env.DAILY_CARD_LIMIT) || 20;
  const n = nutzerDaten?.nutzung;
  const heute = heuteZuerich();
  const verbraucht = n?.datum === heute ? n.anzahl ?? 0 : 0;
  return Math.max(0, limit - verbraucht);
}

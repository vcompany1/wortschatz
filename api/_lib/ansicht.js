/** Für Lernende: erstelltVon entfernen und stattdessen «eigene» setzen (SPEC §3). */
export function fuerAnsicht(karte, { rolle, slug }) {
  const { erstelltVon, ...rest } = karte;
  const sicht = { ...rest, eigene: erstelltVon === slug };
  if (rolle === 'lehrerin') sicht.erstelltVon = erstelltVon;
  return sicht;
}

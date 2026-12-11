/**
 * Für Lernende: erstelltVon entfernen und stattdessen «eigene» setzen (SPEC §3).
 * Abonnierte Karten (aus einer anderen Gruppe) haben «abo: Name» und sind nie «eigene».
 */
export function fuerAnsicht(karte, { rolle, slug }) {
  const { erstelltVon, _aboNutzer, ...rest } = karte;
  const sicht = { ...rest, eigene: Boolean(erstelltVon) && erstelltVon === slug };
  if (_aboNutzer && _aboNutzer === slug) sicht.meinAbo = true; // immer in meinem Deck
  if (rolle === 'lehrerin' && erstelltVon) sicht.erstelltVon = erstelltVon;
  return sicht;
}

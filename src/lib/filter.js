// Filter für «Lernen»: nur Karten meines Decks, die in einem bestimmten Zeitraum neu in die App kamen
// (erstelltAm = Tag, an dem das Wort im Unterricht dran war). Reine Funktionen, mit Tests.
import { plusTage } from './srs.js';

export const GANZES_DECK = { art: 'alle' };

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function tagName(tag, heute) {
  if (tag === heute) return 'Heute';
  if (tag === plusTage(heute, -1)) return 'Gestern';
  const [y, m, d] = tag.split('-').map(Number);
  return `${WOCHENTAG[new Date(y, m - 1, d).getDay()]} ${d}.${m}.`;
}

/** Schlüssel für <select> und Speicher. */
export const filterSchluessel = (f) => (f?.art === 'tag' ? `tag:${f.tag}` : f?.art === 'tage' ? `tage:${f.n}` : 'alle');

export function filterAusSchluessel(s) {
  const [art, wert] = String(s ?? '').split(':');
  if (art === 'tag' && /^\d{4}-\d{2}-\d{2}$/.test(wert)) return { art: 'tag', tag: wert };
  if (art === 'tage' && Number(wert) > 0) return { art: 'tage', n: Number(wert) };
  return GANZES_DECK;
}

/** Passt die Karte zum Filter? (ohne Datum: nur im ganzen Deck) */
export function passt(karte, filter, heute) {
  if (!filter || filter.art === 'alle') return true;
  const t = karte?.erstelltAm;
  if (!t) return false;
  if (filter.art === 'tag') return t === filter.tag;
  return t > plusTage(heute, -filter.n) && t <= heute; // «letzte 7 Tage» = heute und die 6 Tage davor
}

/** Ids meines Decks, die zum Filter passen. */
export function deckGefiltert(deck, kartenNachId, filter, heute) {
  return deck.filter((id) => kartenNachId.has(id) && passt(kartenNachId.get(id), filter, heute));
}

/**
 * Auswahl für das Menü, mit Anzahl Karten meines Decks:
 * ganzes Deck, letzte 7 / 15 / 30 Tage und jeder der letzten 7 Tage einzeln (nur Tage mit Karten).
 */
export function filterOptionen(deck, kartenNachId, heute) {
  const zahl = (f) => deckGefiltert(deck, kartenNachId, f, heute).length;
  const zeitraeume = [
    { filter: GANZES_DECK, text: 'Ganzes Deck' },
    { filter: { art: 'tage', n: 7 }, text: 'Letzte 7 Tage' },
    { filter: { art: 'tage', n: 15 }, text: 'Letzte 15 Tage' },
    { filter: { art: 'tage', n: 30 }, text: 'Letzter Monat' },
  ].map((o) => ({ ...o, anzahl: zahl(o.filter) }));
  const tage = [];
  for (let i = 0; i < 7; i++) {
    const tag = plusTage(heute, -i);
    const filter = { art: 'tag', tag };
    const anzahl = zahl(filter);
    if (anzahl) tage.push({ filter, text: tagName(tag, heute), anzahl });
  }
  return { zeitraeume, tage };
}

/** Kurzer Name des Filters, z. B. für Überschriften. */
export function filterText(filter, heute) {
  if (!filter || filter.art === 'alle') return 'Ganzes Deck';
  if (filter.art === 'tage') return filter.n === 30 ? 'Letzter Monat' : `Letzte ${filter.n} Tage`;
  return tagName(filter.tag, heute);
}

/** Ein gespeicherter Einzeltag, der älter als 7 Tage ist, gilt nicht mehr. */
export function filterNochGueltig(filter, heute) {
  if (filter?.art !== 'tag') return filter ?? GANZES_DECK;
  return filter.tag > plusTage(heute, -7) && filter.tag <= heute ? filter : GANZES_DECK;
}

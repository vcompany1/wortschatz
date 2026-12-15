import { describe, it, expect } from 'vitest';
import { passt, deckGefiltert, filterOptionen, filterSchluessel, filterAusSchluessel, filterText, filterNochGueltig, GANZES_DECK } from './filter.js';

const heute = '2026-12-15'; // Dienstag (13.12. = Sonntag)
const karten = new Map([
  ['heute', { erstelltAm: '2026-12-15' }],
  ['gestern', { erstelltAm: '2026-12-14' }],
  ['gestern2', { erstelltAm: '2026-12-14' }],
  ['sa', { erstelltAm: '2026-12-13' }],
  ['vor7', { erstelltAm: '2026-12-08' }], // 7 Tage her → nicht mehr in «letzte 7 Tage»
  ['vor10', { erstelltAm: '2026-12-05' }],
  ['vor20', { erstelltAm: '2026-11-25' }],
  ['vor40', { erstelltAm: '2026-11-05' }],
  ['ohne', {}],
]);
const deck = [...karten.keys(), 'geloescht'];

describe('Filter fürs Lernen', () => {
  it('ganzes Deck: alle vorhandenen Karten', () => {
    expect(deckGefiltert(deck, karten, GANZES_DECK, heute)).toHaveLength(9);
  });
  it('letzte 7 / 15 / 30 Tage zählen heute mit', () => {
    expect(deckGefiltert(deck, karten, { art: 'tage', n: 7 }, heute)).toEqual(['heute', 'gestern', 'gestern2', 'sa']);
    expect(deckGefiltert(deck, karten, { art: 'tage', n: 15 }, heute)).toEqual(['heute', 'gestern', 'gestern2', 'sa', 'vor7', 'vor10']);
    expect(deckGefiltert(deck, karten, { art: 'tage', n: 30 }, heute)).toHaveLength(7);
  });
  it('einzelner Tag', () => {
    expect(deckGefiltert(deck, karten, { art: 'tag', tag: '2026-12-14' }, heute)).toEqual(['gestern', 'gestern2']);
  });
  it('Karten ohne Datum nur im ganzen Deck', () => {
    expect(passt(karten.get('ohne'), { art: 'tage', n: 30 }, heute)).toBe(false);
    expect(passt(karten.get('ohne'), GANZES_DECK, heute)).toBe(true);
  });
  it('Menü: Zeiträume mit Anzahl, einzelne Tage nur wenn es Karten gibt', () => {
    const { zeitraeume, tage } = filterOptionen(deck, karten, heute);
    expect(zeitraeume.map((z) => [z.text, z.anzahl])).toEqual([['Ganzes Deck', 9], ['Letzte 7 Tage', 4], ['Letzte 15 Tage', 6], ['Letzter Monat', 7]]);
    expect(tage.map((t) => [t.text, t.anzahl])).toEqual([['Heute', 1], ['Gestern', 2], ['So 13.12.', 1]]);
  });
  it('Schlüssel hin und zurück', () => {
    for (const f of [GANZES_DECK, { art: 'tage', n: 15 }, { art: 'tag', tag: '2026-12-13' }]) {
      expect(filterAusSchluessel(filterSchluessel(f))).toEqual(f);
    }
    expect(filterAusSchluessel('unsinn')).toEqual(GANZES_DECK);
  });
  it('Texte und alte Tage', () => {
    expect(filterText({ art: 'tag', tag: '2026-12-14' }, heute)).toBe('Gestern');
    expect(filterText({ art: 'tage', n: 30 }, heute)).toBe('Letzter Monat');
    expect(filterNochGueltig({ art: 'tag', tag: '2026-12-01' }, heute)).toEqual(GANZES_DECK);
    expect(filterNochGueltig({ art: 'tag', tag: '2026-12-13' }, heute)).toEqual({ art: 'tag', tag: '2026-12-13' });
  });
});

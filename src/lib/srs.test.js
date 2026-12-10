import { describe, it, expect } from 'vitest';
import { bewerten, warteschlange, plusTage, heuteStr, abstandText, START_EASE } from './srs.js';

const H = '2026-12-10';

describe('plusTage / heuteStr', () => {
  it('rechnet über Monats- und Jahresgrenzen', () => {
    expect(plusTage('2026-12-30', 3)).toBe('2027-01-02');
    expect(plusTage('2027-02-27', 2)).toBe('2027-03-01');
  });
  it('formatiert lokal', () => expect(heuteStr(new Date(2026, 0, 5))).toBe('2026-01-05'));
});

describe('bewerten', () => {
  it('neue Karte: schwer → morgen, ease sinkt', () => {
    const z = bewerten(undefined, 'schwer', H, 1);
    expect(z).toMatchObject({ intervall: 1, ease: 2.3, faellig: '2026-12-11', wiederholungen: 1, erstmals: H, letzte: H, bewertung: 'schwer', ts: 1 });
  });
  it('neue Karte: mittel → 2 Tage', () => {
    expect(bewerten(undefined, 'mittel', H)).toMatchObject({ intervall: 2, ease: START_EASE, faellig: '2026-12-12' });
  });
  it('neue Karte: leicht → 4 Tage, ease steigt', () => {
    expect(bewerten(undefined, 'leicht', H)).toMatchObject({ intervall: 4, ease: 2.65, faellig: '2026-12-14' });
  });
  it('Intervalle wachsen mit ease', () => {
    const z1 = { intervall: 4, ease: 2.5, erstmals: '2026-12-01', wiederholungen: 2 };
    expect(bewerten(z1, 'mittel', H).intervall).toBe(10);
    expect(bewerten(z1, 'leicht', H).intervall).toBe(13);
    const z2 = bewerten(z1, 'schwer', H);
    expect(z2.intervall).toBe(1);
    expect(z2.erstmals).toBe('2026-12-01');
    expect(z2.wiederholungen).toBe(3);
  });
  it('ease bleibt zwischen 1.3 und 3.0', () => {
    let z;
    for (let i = 0; i < 10; i++) z = bewerten(z, 'schwer', H);
    expect(z.ease).toBe(1.3);
    for (let i = 0; i < 20; i++) z = bewerten(z, 'leicht', H);
    expect(z.ease).toBe(3);
  });
  it('lehnt unbekannte Bewertungen ab', () => expect(() => bewerten(undefined, 'super', H)).toThrow());
});

describe('warteschlange', () => {
  const deck = ['a', 'b', 'c', 'd', 'e', 'f'];
  const fortschritt = {
    a: { faellig: '2026-12-12', ease: 2.5, erstmals: '2026-12-01' }, // noch nicht fällig
    b: { faellig: '2026-12-10', ease: 2.5, erstmals: '2026-12-01' }, // heute fällig
    c: { faellig: '2026-12-08', ease: 2.5, erstmals: '2026-12-01' }, // überfällig
    d: { faellig: '2026-12-10', ease: 1.5, erstmals: '2026-12-01' }, // heute, schwieriger
  };
  it('fällige zuerst (älteste, dann schwierigste), dann neue', () => {
    const w = warteschlange(deck, fortschritt, H, 10);
    expect(w.ids).toEqual(['c', 'd', 'b', 'e', 'f']);
    expect(w).toMatchObject({ faellig: 3, neu: 2, neuUebrig: 0 });
  });
  it('begrenzt neue Karten pro Tag, inkl. heute schon gelernte', () => {
    const f = { ...fortschritt, x: { faellig: '2026-12-12', ease: 2.5, erstmals: H } };
    const w = warteschlange([...deck, 'x'], f, H, 2);
    expect(w.ids).toEqual(['c', 'd', 'b', 'e']);
    expect(w).toMatchObject({ neu: 1, neuUebrig: 1 });
  });
  it('extraNeu erlaubt mehr neue Karten', () => {
    const w = warteschlange(deck, {}, H, 2, 3);
    expect(w.ids).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('leeres Deck', () => expect(warteschlange([], {}, H, 10).ids).toEqual([]));
});

describe('abstandText', () => {
  it('formatiert', () => {
    expect(abstandText(1)).toBe('morgen');
    expect(abstandText(4)).toBe('in 4 Tagen');
    expect(abstandText(45)).toBe('in 2 Monaten');
  });
});

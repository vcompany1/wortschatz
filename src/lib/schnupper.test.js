import { describe, it, expect } from 'vitest';
import { einladungLesen, einladungsLink, tageMitKarten, kartenVomTag, tagKurz } from './schnupper.js';

const k = (id, erstelltAm, extra = {}) => ({ id, erstelltAm, ...extra });
const karten = [k('a', '2026-12-10'), k('b', '2026-12-13'), k('c', '2026-12-13'), k('d', '2026-12-11'), k('klasse~x', '2026-12-14', { abo: 'Víctor' })];

describe('Einladungslink', () => {
  it('liest PIN und Tag aus dem #-Teil', () => {
    expect(einladungLesen('#runde=2525&tag=2026-12-14')).toEqual({ pin: '2525', tag: '2026-12-14' });
    expect(einladungLesen('#runde=2525')).toEqual({ pin: '2525', tag: null });
    expect(einladungLesen('#runde=2525&tag=morgen')).toEqual({ pin: '2525', tag: null });
  });
  it('ignoriert alles andere', () => {
    expect(einladungLesen('')).toBeNull();
    expect(einladungLesen('#irgendwas')).toBeNull();
    expect(einladungLesen('#runde=abc')).toBeNull();
  });
  it('baut den Link (PIN nur im #-Teil)', () => {
    const link = einladungsLink('https://wortschatz-phi.vercel.app/', '2525', '2026-12-14');
    expect(link).toBe('https://wortschatz-phi.vercel.app/#runde=2525&tag=2026-12-14');
    expect(einladungLesen(new URL(link).hash)).toEqual({ pin: '2525', tag: '2026-12-14' });
  });
});

describe('Wörter vom Tag', () => {
  it('Tage mit neuen Karten, neueste zuerst, ohne abonnierte Karten', () => {
    expect(tageMitKarten(karten)).toEqual([{ tag: '2026-12-13', anzahl: 2 }, { tag: '2026-12-11', anzahl: 1 }, { tag: '2026-12-10', anzahl: 1 }]);
  });
  it('Karten genau dieses Tages', () => {
    expect(kartenVomTag(karten, '2026-12-11')).toEqual({ tag: '2026-12-11', karten: [karten[3]] });
  });
  it('ohne Karten an diesem Tag: der neueste Tag', () => {
    expect(kartenVomTag(karten, '2026-12-01').tag).toBe('2026-12-13');
    expect(kartenVomTag(karten, null).karten.map((x) => x.id)).toEqual(['b', 'c']);
    expect(kartenVomTag([], null)).toEqual({ tag: null, karten: [] });
  });
  it('kurzes Datum', () => {
    expect(tagKurz('2026-12-04')).toBe('4.12.');
  });
});

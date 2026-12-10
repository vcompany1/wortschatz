import { describe, it, expect } from 'vitest';
import { bewerten, nochmal, warteschlange, mischen, plusTage, heuteStr, abstandText, START_EASE } from './srs.js';

const H = '2026-12-10';
const OHNE_STREUUNG = { zufall: () => 0.5, ts: 1 };
const b = (alt, wert, tag = H) => bewerten(alt, wert, tag, OHNE_STREUUNG);

describe('plusTage / heuteStr', () => {
  it('rechnet über Monats- und Jahresgrenzen', () => {
    expect(plusTage('2026-12-30', 3)).toBe('2027-01-02');
    expect(plusTage('2027-02-27', 2)).toBe('2027-03-01');
  });
  it('formatiert lokal', () => expect(heuteStr(new Date(2026, 0, 5))).toBe('2026-01-05'));
});

describe('bewerten – neue Karten (Lernphase)', () => {
  it('schwer → morgen, ease sinkt', () => {
    expect(b(undefined, 'schwer')).toMatchObject({ intervall: 1, ease: 2.3, faellig: '2026-12-11', wiederholungen: 1, erstmals: H, letzte: H, bewertung: 'schwer', ts: 1 });
  });
  it('mittel → morgen', () => expect(b(undefined, 'mittel')).toMatchObject({ intervall: 1, ease: START_EASE }));
  it('leicht → 3 Tage, ease steigt', () => expect(b(undefined, 'leicht')).toMatchObject({ intervall: 3, ease: 2.65 }));
  it('am selben Tag nochmals bewertet: zählt neu, nicht vervielfacht', () => {
    const z = b(undefined, 'mittel');
    expect(b(z, 'mittel').intervall).toBe(1);
    expect(b(z, 'leicht').intervall).toBe(3);
  });
  it('mehrmals «schwer» am selben Tag senkt ease nur einmal', () => {
    const z = b(b(b(undefined, 'schwer'), 'schwer'), 'schwer');
    expect(z.ease).toBe(2.3);
    expect(z.wiederholungen).toBe(3);
  });
});

describe('bewerten – Wiederholungen', () => {
  const z = { intervall: 4, ease: 2.5, erstmals: '2026-12-01', letzte: '2026-12-06', wiederholungen: 2, bewertung: 'mittel' };
  it('mittel: intervall × ease', () => expect(b(z, 'mittel').intervall).toBe(10));
  it('leicht: intervall × ease × 1.3, ease steigt', () => {
    expect(b(z, 'leicht')).toMatchObject({ intervall: 13, ease: 2.65 });
  });
  it('schwer: zurück auf morgen, erstmals bleibt', () => {
    expect(b(z, 'schwer')).toMatchObject({ intervall: 1, ease: 2.3, erstmals: '2026-12-01', wiederholungen: 3 });
  });
  it('mittel holt eine niedrige ease langsam zurück, aber nicht über 2.5', () => {
    expect(b({ ...z, ease: 1.5 }, 'mittel').ease).toBe(1.55);
    expect(b({ ...z, ease: 2.6 }, 'mittel').ease).toBe(2.6);
  });
  it('ease bleibt zwischen 1.3 und 3.0', () => {
    let s = z;
    for (let i = 0; i < 10; i++) s = b({ ...s, letzte: '2026-12-01' }, 'schwer');
    expect(s.ease).toBe(1.3);
    for (let i = 0; i < 20; i++) s = b({ ...s, letzte: '2026-12-01' }, 'leicht');
    expect(s.ease).toBe(3);
  });
  it('streut Abstände um ±10 %', () => {
    const lang = { ...z, intervall: 20 };
    expect(bewerten(lang, 'mittel', H, { zufall: () => 0 }).intervall).toBe(45);     // 50 × 0.9
    expect(bewerten(lang, 'mittel', H, { zufall: () => 0.999 }).intervall).toBe(55); // 50 × 1.1
  });
  it('lehnt unbekannte Bewertungen ab', () => expect(() => b(undefined, 'super')).toThrow());
});

describe('nochmal (in derselben Sitzung)', () => {
  const alt = { intervall: 4 };
  it('schwer: wieder nach 3, 5, 8 Karten, dann nicht mehr', () => {
    expect(nochmal(alt, 'schwer', 0)).toBe(3);
    expect(nochmal(alt, 'schwer', 1)).toBe(5);
    expect(nochmal(alt, 'schwer', 2)).toBe(8);
    expect(nochmal(alt, 'schwer', 3)).toBeNull();
  });
  it('neue Karte mit mittel: einmal nochmals', () => {
    expect(nochmal(undefined, 'mittel', 0)).toBe(5);
    expect(nochmal(alt, 'mittel', 0)).toBeNull();
  });
  it('leicht: nie', () => {
    expect(nochmal(undefined, 'leicht', 0)).toBeNull();
    expect(nochmal(alt, 'leicht', 0)).toBeNull();
  });
});

describe('warteschlange', () => {
  const deck = ['a', 'b', 'c', 'd', 'e', 'f'];
  const fortschritt = {
    a: { faellig: '2026-12-12', ease: 2.5, erstmals: '2026-12-01' }, // noch nicht fällig
    b: { faellig: '2026-12-10', ease: 2.5, erstmals: '2026-12-01' }, // heute fällig
    c: { faellig: '2026-12-08', ease: 2.5, erstmals: '2026-12-01' }, // überfällig
    d: { faellig: '2026-12-10', ease: 1.5, erstmals: '2026-12-01' }, // heute, schwieriger
  };
  const ohneMischen = () => 0.999999;

  it('fällige nach Dringlichkeit, neue dazwischen verteilt', () => {
    const w = warteschlange(deck, fortschritt, H, 10, 0, ohneMischen);
    expect(w.ids).toEqual(['c', 'd', 'e', 'b', 'f']); // dringendste zuerst, neue verteilt
    expect(w).toMatchObject({ faellig: 3, neu: 2, neuUebrig: 0 });
  });

  it('begrenzt neue Karten pro Tag, inkl. heute schon gelernte, und nimmt die ältesten', () => {
    const f = { ...fortschritt, x: { faellig: '2026-12-12', ease: 2.5, erstmals: H } };
    const w = warteschlange([...deck, 'x'], f, H, 2, 0, ohneMischen);
    expect(w.ids.filter((id) => 'ef'.includes(id))).toEqual(['e']);
    expect(w).toMatchObject({ neu: 1, neuUebrig: 1 });
  });

  it('extraNeu erlaubt mehr neue Karten', () => {
    const w = warteschlange(deck, {}, H, 2, 3, ohneMischen);
    expect(new Set(w.ids)).toEqual(new Set(['a', 'b', 'c', 'd', 'e']));
  });

  it('nur neue Karten: alle drin', () => {
    expect(warteschlange(['a', 'b', 'c'], {}, H, 10).ids).toHaveLength(3);
  });

  it('leeres Deck', () => expect(warteschlange([], {}, H, 10).ids).toEqual([]));
});

describe('mischen / abstandText', () => {
  it('mischt ohne Elemente zu verlieren', () => {
    expect(mischen([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it('formatiert Abstände', () => {
    expect(abstandText(1)).toBe('morgen');
    expect(abstandText(4)).toBe('in 4 Tagen');
    expect(abstandText(45)).toBe('in 2 Monaten');
  });
});

import { einheiten, istRueck, basisId } from './srs.js';
describe('zwei Richtungen', () => {
  const hat = (id) => id !== 'ohne';
  it('rückwärts erst ab Intervall ≥ 3 und nur mit Lückensatz', () => {
    const f = { a: { intervall: 1 }, b: { intervall: 3 }, ohne: { intervall: 10 } };
    expect(einheiten(['a', 'b', 'ohne', 'neu'], f, hat)).toEqual(['a', 'b', 'b:r', 'ohne', 'neu']);
  });
  it('einmal freigeschaltet bleibt rückwärts drin, auch wenn vorwärts wieder schwer war', () => {
    const f = { a: { intervall: 1 }, 'a:r': { intervall: 2 } };
    expect(einheiten(['a'], f, hat)).toEqual(['a', 'a:r']);
  });
  it('istRueck / basisId', () => {
    expect(istRueck('a:r')).toBe(true);
    expect(basisId('a:r')).toBe('a');
    expect(basisId('a')).toBe('a');
  });
  it('nie beide Richtungen in derselben Sitzung (vorwärts hat Vorrang)', () => {
    const f = {
      a: { faellig: '2026-12-10', ease: 2.5, erstmals: '2026-12-01', letzte: '2026-12-05' },
      'a:r': { faellig: '2026-12-09', ease: 2.5, erstmals: '2026-12-05', letzte: '2026-12-05' },
    };
    expect(warteschlange(['a', 'a:r'], f, H, 10).ids).toEqual(['a']);
  });
  it('neue Rückwärts-Karte nicht am Tag, an dem vorwärts geübt wurde', () => {
    const f = { a: { faellig: '2026-12-14', ease: 2.5, erstmals: '2026-12-01', letzte: H, intervall: 4 } };
    expect(warteschlange(['a', 'a:r'], f, H, 10).ids).toEqual([]);
    expect(warteschlange(['a', 'a:r'], f, '2026-12-11', 10).ids).toEqual(['a:r']);
  });
});

import { describe, it, expect } from 'vitest';
import { frageErstellen, fragenErstellen, moeglicheTypen, istRichtig, punkte, auswerten, loesungsText, kalenderwoche, besser } from './spiel.js';

const K = (id, wort, wortart, extra = {}) => ({ id, wort, wortart, bedeutung: `Bedeutung von ${wort}`, beispiele: ['x'], luecke: null, ...extra });
const nomen = (id, wort, artikel) => K(id, wort, 'Nomen', { artikel, luecke: { satz: `Ein ___ hier.`, loesung: wort } });
const KARTEN = [
  nomen('erziehung', 'Erziehung', 'die'),
  nomen('ergebnis', 'Ergebnis', 'das'),
  nomen('aerger', 'Ärger', 'der'),
  nomen('geduld', 'Geduld', 'die'),
  nomen('inhalt', 'Inhalt', 'der'),
  K('zugeben', 'zugeben', 'Verb', { luecke: { satz: 'Er hat es ___.', loesung: 'zugegeben' } }),
  K('vorhaben', 'etw. vorhaben', 'Verb', { luecke: { satz: 'Was ___ ihr ___?', loesung: 'habt … vor' } }),
  K('genehmigen', 'genehmigen', 'Verb', { luecke: { satz: 'Er hat es ___.', loesung: 'genehmigt' } }),
  K('streichen', 'streichen', 'Verb', { luecke: { satz: 'Wir ___ die Wand.', loesung: 'streichen' } }),
  K('spannend', 'spannend', 'Adjektiv'),
];
const nachId = (id) => KARTEN.find((k) => k.id === id);
let seed = 1;
const zufall = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

describe('Fragen', () => {
  it('Fragetypen je nach Karte', () => {
    expect(moeglicheTypen(KARTEN[0]).sort()).toEqual(['artikel', 'bedeutungWort', 'luecke', 'wortBedeutung']);
    expect(moeglicheTypen(KARTEN[9]).sort()).toEqual(['bedeutungWort', 'wortBedeutung']);
  });

  it('Artikel-Frage', () => {
    const f = frageErstellen(KARTEN[0], KARTEN, KARTEN, zufall, 'artikel');
    expect(f).toMatchObject({ typ: 'artikel', optionen: ['der', 'die', 'das'], richtig: 'die', wort: 'Erziehung' });
  });

  it('Ablenker: 4 verschiedene Optionen, möglichst gleiche Wortart', () => {
    for (let i = 0; i < 20; i++) {
      const f = frageErstellen(KARTEN[5], KARTEN, KARTEN, zufall, 'bedeutungWort');
      expect(new Set(f.optionen).size).toBe(4);
      expect(f.optionen).toContain('zugeben');
      const wortarten = f.optionen.map((id) => nachId(id).wortart);
      expect(wortarten.filter((w) => w === 'Verb').length).toBe(4); // es gibt genug Verben
    }
  });

  it('Lückensatz: Ablenker mit gleicher Anzahl Lücken und anderer Lösung', () => {
    const f = frageErstellen(KARTEN[5], KARTEN, KARTEN, zufall, 'luecke');
    for (const id of f.optionen.filter((x) => x !== 'zugeben')) {
      expect(nachId(id).luecke.loesung.split(' … ')).toHaveLength(1);
    }
  });

  it('fragenErstellen: jede Karte einmal, nie zweimal hintereinander', () => {
    const f = fragenErstellen(KARTEN, KARTEN, 10, zufall);
    expect(f).toHaveLength(10);
    expect(new Set(f.map((x) => x.id)).size).toBe(10);
    const lang = fragenErstellen(KARTEN.slice(0, 3), KARTEN, 30, zufall);
    for (let i = 1; i < lang.length; i++) expect(lang[i].id).not.toBe(lang[i - 1].id);
  });

  it('kleines Deck mit 1 Karte: Ablenker kommen aus allen Karten', () => {
    const f = fragenErstellen([KARTEN[5]], KARTEN, 3, zufall);
    expect(f).toHaveLength(3);
    for (const q of f) if (q.typ !== 'artikel') expect(q.optionen.length).toBe(4);
  });
});

describe('Punkte', () => {
  it('Runde: 100 + Tempobonus bis 50', () => {
    expect(punkte({ richtig: true, ms: 2000, serie: 1, modus: 'runde' })).toBe(150);
    expect(punkte({ richtig: true, ms: 7500, serie: 1, modus: 'runde' })).toBe(125);
    expect(punkte({ richtig: true, ms: 20000, serie: 1, modus: 'runde' })).toBe(100);
    expect(punkte({ richtig: false, ms: 1000, serie: 0, modus: 'runde' })).toBe(0);
  });
  it('Serienbonus ab 3 richtigen in Folge, höchstens +30', () => {
    expect(punkte({ richtig: true, ms: 20000, serie: 3, modus: 'runde' })).toBe(110);
    expect(punkte({ richtig: true, ms: 20000, serie: 9, modus: 'runde' })).toBe(130);
  });
  it('Sprint: kein Tempobonus (Tempo zählt über die Anzahl)', () => {
    expect(punkte({ richtig: true, ms: 500, serie: 1, modus: 'sprint' })).toBe(100);
  });
  it('auswerten prüft mit den echten Karten', () => {
    const r = auswerten([
      { id: 'erziehung', typ: 'artikel', gewaehlt: 'die', ms: 2000 },
      { id: 'zugeben', typ: 'bedeutungWort', gewaehlt: 'zugeben', ms: 2000 },
      { id: 'ergebnis', typ: 'artikel', gewaehlt: 'die', ms: 2000 },
      { id: 'gibtsnicht', typ: 'bedeutungWort', gewaehlt: 'gibtsnicht', ms: 2000 },
    ], nachId, 'runde');
    expect(r).toMatchObject({ punkte: 300, richtig: 2, fragen: 4, zeitMs: 8000 });
    expect(istRichtig({ typ: 'artikel', gewaehlt: 'der' }, KARTEN[2])).toBe(true);
  });
});

describe('Hilfsfunktionen', () => {
  it('Lösungstext', () => {
    expect(loesungsText({ typ: 'artikel' }, KARTEN[0])).toBe('die Erziehung');
    expect(loesungsText({ typ: 'luecke' }, KARTEN[6])).toBe('Was habt ihr vor?');
    expect(loesungsText({ typ: 'bedeutungWort' }, KARTEN[5])).toBe('zugeben');
  });
  it('ISO-Kalenderwoche', () => {
    expect(kalenderwoche('2026-12-10')).toBe('2026-W50');
    expect(kalenderwoche('2026-12-14')).toBe('2026-W51'); // Montag
    expect(kalenderwoche('2026-12-13')).toBe('2026-W50'); // Sonntag
    expect(kalenderwoche('2027-01-01')).toBe('2026-W53');
  });
  it('besser: mehr Punkte, bei Gleichstand schneller', () => {
    expect(besser({ punkte: 900, zeitMs: 50000 }, { punkte: 800, zeitMs: 1 })).toBe(true);
    expect(besser({ punkte: 900, zeitMs: 40000 }, { punkte: 900, zeitMs: 50000 })).toBe(true);
    expect(besser({ punkte: 900, zeitMs: 60000 }, { punkte: 900, zeitMs: 50000 })).toBe(false);
    expect(besser({ punkte: 1 }, null)).toBe(true);
  });
});

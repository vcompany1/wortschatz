import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { karteBereinigen, lueckeBereinigen, verraetWort } from './karte.js';

const gut = {
  wort: 'die Erziehung', wortart: 'Nomen', merkmale: [], artikel: null, plural: 'kein Plural', formen: null, rektion: null,
  bedeutung: 'Eltern zeigen Kindern, wie man sich verhält.',
  beispiele: ['Die Erziehung ist nicht einfach.', 'Sie legen Wert auf gute Erziehung.'],
  luecke: { satz: 'Gute ___ braucht Zeit.', loesung: 'Erziehung' },
  aehnlich: [], gegenteil: [], wortfamilie: ['erziehen'], achtung: null, unbekannt: 'weg',
};

describe('karteBereinigen', () => {
  it('zieht den Artikel aus dem Wort und ignoriert fremde Felder', () => {
    const { karte, fehler } = karteBereinigen(gut);
    expect(fehler).toBeNull();
    expect(karte.wort).toBe('Erziehung');
    expect(karte.artikel).toBe('die');
    expect(karte.unbekannt).toBeUndefined();
  });
  it('ersetzt ß und kürzt Leerzeichen', () => {
    const { karte } = karteBereinigen({ ...gut, bedeutung: '  Eine  grosse   Straße. ' });
    expect(karte.bedeutung).toBe('Eine grosse Strasse.');
  });
  it('verlangt Artikel und Plural bei Nomen', () => {
    expect(karteBereinigen({ ...gut, wort: 'Erziehung', artikel: null }).fehler).toMatch(/Artikel/);
    expect(karteBereinigen({ ...gut, plural: '' }).fehler).toMatch(/Plural/);
  });
  it('verlangt Wort, Bedeutung und ein Beispiel', () => {
    expect(karteBereinigen({ ...gut, wort: '' }).fehler).toMatch(/Wort/);
    expect(karteBereinigen({ ...gut, bedeutung: '' }).fehler).toMatch(/Bedeutung/);
    expect(karteBereinigen({ ...gut, beispiele: [] }).fehler).toMatch(/Beispiel/);
  });
  it('nimmt Listen auch als Text mit Kommas', () => {
    expect(karteBereinigen({ ...gut, aehnlich: 'gross, riesig · enorm' }).karte.aehnlich).toEqual(['gross', 'riesig', 'enorm']);
  });
  it('unbekannte Wortart → Andere, Artikel nur bei Nomen', () => {
    const { karte } = karteBereinigen({ ...gut, wort: 'schnell', wortart: 'Quatsch', artikel: 'der' });
    expect(karte.wortart).toBe('Andere');
    expect(karte.artikel).toBeNull();
    expect(karte.plural).toBeNull();
  });
  it('filtert Merkmale', () => {
    expect(karteBereinigen({ ...gut, wortart: 'Verb', wort: 'zugeben', merkmale: ['trennbar', 'blau'] }).karte.merkmale).toEqual(['trennbar']);
  });
});

describe('lueckeBereinigen', () => {
  it('prüft, dass Lücken und Lösungsteile zusammenpassen', () => {
    expect(lueckeBereinigen({ satz: 'Was ___ ihr ___?', loesung: 'habt … vor' })).toEqual({ satz: 'Was ___ ihr ___?', loesung: 'habt … vor' });
    expect(lueckeBereinigen({ satz: 'Was ___ ihr ___?', loesung: 'habt ... vor' }).loesung).toBe('habt … vor');
    expect(lueckeBereinigen({ satz: 'Was ___ ihr?', loesung: 'habt … vor' })).toBeNull();
    expect(lueckeBereinigen({ satz: 'Ohne Lücke.', loesung: 'x' })).toBeNull();
    expect(lueckeBereinigen(null)).toBeNull();
  });
  it('normalisiert lange Unterstriche', () => {
    expect(lueckeBereinigen({ satz: 'Gute _______ braucht Zeit.', loesung: 'Erziehung' }).satz).toBe('Gute ___ braucht Zeit.');
  });
});

describe('verraetWort', () => {
  it('erkennt das Wort und seine Familie', () => {
    expect(verraetWort('Ein Teil einer Arbeit. Man macht die Arbeitsschritte nacheinander.', 'Arbeitsschritt')).toBe(true);
    expect(verraetWort('Etwas, das man selbst erlebt hat.', 'Erlebnis')).toBe(true);
  });
  it('lässt gute Erklärungen durch', () => {
    expect(verraetWort('Eltern zeigen Kindern, wie man sich verhält.', 'Erziehung')).toBe(false);
    expect(verraetWort('Es stört mich (nicht).', 'etw. macht mir (nichts) aus')).toBe(false);
    expect(verraetWort('Von einer Person viel Kraft fordern.', 'jdm. (körperlich) einiges / viel abverlangen')).toBe(false);
  });
});

const datenDatei = new URL('../../../wortschatz-daten/karten.json', import.meta.url);
describe.runIf(existsSync(datenDatei))('Startkarten', () => {
  it('alle 58 Karten sind gültig und bleiben beim Bereinigen gleich', () => {
    const { karten } = JSON.parse(readFileSync(datenDatei, 'utf8'));
    for (const k of karten) {
      const { karte, fehler } = karteBereinigen(k);
      expect(fehler, k.id).toBeNull();
      for (const f of Object.keys(karte)) expect(karte[f], `${k.id}.${f}`).toEqual(k[f]);
    }
  });
  it('keine Erklärung verrät das Wort (ausser «deshalb / weil», das keine Rückwärts-Karte hat)', () => {
    const { karten } = JSON.parse(readFileSync(datenDatei, 'utf8'));
    const verraten = karten.filter((k) => k.luecke && verraetWort(k.bedeutung, k.wort)).map((k) => k.id);
    expect(verraten).toEqual([]);
  });
});

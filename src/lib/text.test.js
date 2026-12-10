import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { slug, schluessel, ohneEszett, gueltigerName } from './text.js';

describe('slug', () => {
  it('wandelt Umlaute und Akzente um', () => {
    expect(slug('Víctor')).toBe('victor');
    expect(slug('Jürgen Müller')).toBe('juergen-mueller');
    expect(slug('Straße')).toBe('strasse');
  });
  it('entfernt Sonderzeichen', () => {
    expect(slug('  macht mir (nichts) aus ')).toBe('macht-mir-nichts-aus');
  });
});

describe('schluessel', () => {
  it('entfernt den Artikel', () => {
    expect(schluessel('die Erziehung')).toBe('erziehung');
    expect(schluessel('Erziehung')).toBe('erziehung');
    expect(schluessel('Das Ergebnis.')).toBe('ergebnis');
  });
  it('entfernt sich / etw. / jdm.', () => {
    expect(schluessel('sich erkundigen')).toBe('erkundigen');
    expect(schluessel('etw. vorhaben')).toBe('vorhaben');
    expect(schluessel('jdm. (körperlich) einiges / viel abverlangen')).toBe('(körperlich) einiges / viel abverlangen');
    expect(schluessel('etw. macht mir (nichts) aus')).toBe('macht mir (nichts) aus');
  });
  it('lässt «die» mitten im Ausdruck stehen', () => {
    expect(schluessel('die Absicht haben')).toBe('absicht haben');
    expect(schluessel('in der Lage sein')).toBe('in der lage sein');
  });
});

describe('ohneEszett / gueltigerName', () => {
  it('ersetzt ß', () => expect(ohneEszett('mäßig groß')).toBe('mässig gross'));
  it('prüft Namen', () => {
    expect(gueltigerName('Víctor')).toBe(true);
    expect(gueltigerName('Anna-Lena')).toBe(true);
    expect(gueltigerName('')).toBe(false);
    expect(gueltigerName('<script>')).toBe(false);
    expect(gueltigerName('x'.repeat(31))).toBe(false);
  });
});

// Die Startkarten im Daten-Repo wurden mit derselben Regel erzeugt:
const datenDatei = new URL('../../../wortschatz-daten/karten.json', import.meta.url);
describe.runIf(existsSync(datenDatei))('karten.json', () => {
  it('jede Karte hat den richtigen schluessel und eine eindeutige id', () => {
    const { karten } = JSON.parse(readFileSync(datenDatei, 'utf8'));
    const ids = new Set();
    for (const k of karten) {
      expect(k.schluessel).toBe(schluessel(k.wort));
      expect(ids.has(k.id)).toBe(false);
      ids.add(k.id);
    }
  });
});

import { lueckenTeile } from './text.js';
describe('lueckenTeile', () => {
  it('eine Lücke', () => {
    expect(lueckenTeile('Gute ___ braucht Zeit.', 'Erziehung')).toEqual([{ text: 'Gute ' }, { loesung: 'Erziehung' }, { text: ' braucht Zeit.' }]);
  });
  it('zwei Lücken (trennbares Verb)', () => {
    expect(lueckenTeile('Was ___ ihr in den Ferien ___?', 'habt … vor')).toEqual([
      { text: 'Was ' }, { loesung: 'habt' }, { text: ' ihr in den Ferien ' }, { loesung: 'vor' }, { text: '?' },
    ]);
  });
  it('Lücke am Anfang', () => {
    expect(lueckenTeile('___ wollte ich schlafen.', 'Eigentlich')[0]).toEqual({ loesung: 'Eigentlich' });
  });
});

// Gruppen: getrennte Daten pro PIN, abonniertes Deck aus der Klasse (nur lesen, immer aktuell).
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeUmgebung, aufruf } from './fake.js';
import { _cacheLeeren } from '../_lib/github.js';
import { pinHash, anmeldungAusPin } from '../_lib/gruppen.js';
import login from '../login.js';
import karten from '../karten.js';
import nutzer from '../nutzer.js';
import spiel from '../spiel.js';
import fortschritt from '../fortschritt.js';
import generieren from '../generieren.js';

const KLASSE_PIN = '1234';
const FREUNDE_PIN = '5678';
const FREUNDE_LEITUNG = '112233';
const kopf = (pin, nutzer) => ({ 'x-pin': pin, 'x-nutzer': nutzer });

const karte = (id, wort, artikel, von) => ({ id, schluessel: id, wort, wortart: 'Nomen', artikel, plural: 'x', bedeutung: 'Eine Erklärung.', beispiele: ['Ein Satz.'], erstelltVon: von });

let env;
beforeEach(() => {
  Object.assign(process.env, { DATA_REPO: 'x/y', DATA_BRANCH: 'test', GITHUB_TOKEN: 't', CLASS_PIN: KLASSE_PIN, TEACHER_PIN: '987654', ANTHROPIC_API_KEY: 'k', DAILY_CARD_LIMIT: '20' });
  _cacheLeeren();
  env = fakeUmgebung();
  env.setzen('gruppen.json', { gruppen: [
    { id: 'freunde', name: 'Freunde & Familie', ziel: 300, pinHash: pinHash(FREUNDE_PIN), leitungPinHash: pinHash(FREUNDE_LEITUNG), abos: [{ gruppe: 'klasse', nutzer: 'victor' }] },
  ] });
  // Klasse
  env.setzen('karten.json', { version: 1, karten: [karte('erziehung', 'Erziehung', 'die', 'victor'), karte('ergebnis', 'Ergebnis', 'das', 'maryna'), karte('geheim', 'Geheimnis', 'das', 'maryna')] });
  env.setzen('nutzer/victor.json', { name: 'Víctor', slug: 'victor', deck: ['erziehung', 'ergebnis'] });
  env.setzen('nutzer/maryna.json', { name: 'Maryna', slug: 'maryna', deck: ['ergebnis', 'geheim'] });
  // Freunde
  env.setzen('gruppen/freunde/karten.json', { version: 1, karten: [karte('apfel', 'Apfel', 'der', 'mama')] });
  env.setzen('gruppen/freunde/nutzer/mama.json', { name: 'Mama', slug: 'mama', deck: ['apfel'] });
  env.setzen('gruppen/freunde/nutzer/victor.json', { name: 'Víctor', slug: 'victor', deck: [] });
});

describe('Anmeldung und Gruppe', () => {
  it('der PIN bestimmt Gruppe und Rolle', async () => {
    expect((await anmeldungAusPin(KLASSE_PIN)).gruppe.id).toBe('klasse');
    expect(await anmeldungAusPin(FREUNDE_PIN)).toMatchObject({ rolle: 'schueler', gruppe: { id: 'freunde', ziel: 300 } });
    expect(await anmeldungAusPin(FREUNDE_LEITUNG)).toMatchObject({ rolle: 'lehrerin', gruppe: { id: 'freunde' } });
    expect(await anmeldungAusPin('0000')).toBeNull();
  });

  it('neue Person landet im Ordner der Gruppe, die Antwort nennt die Gruppe', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: FREUNDE_PIN, name: 'Lara' } });
    expect(r.status).toBe(200);
    expect(r.body.gruppe).toEqual({ id: 'freunde', name: 'Freunde & Familie' });
    expect(env.holen('gruppen/freunde/nutzer/lara.json')).toMatchObject({ name: 'Lara' });
    expect(env.holen('nutzer/lara.json')).toBeNull();
  });

  it('ein Name aus der Klasse ist in der anderen Gruppe neu', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: FREUNDE_PIN, name: 'Maryna' } });
    expect(r.body.existiert).toBe(false);
  });

  it('PIN-Hashes stehen in gruppen.json, nie die PINs selbst', () => {
    const text = env.dateien.get('gruppen.json').text;
    expect(text).not.toContain(FREUNDE_PIN);
    expect(text).not.toContain(FREUNDE_LEITUNG);
  });
});

describe('Karten pro Gruppe und Abo', () => {
  it('die Gruppe sieht ihre Karten + Víctors Klassen-Deck, aber nicht den Rest der Klasse', async () => {
    const r = await aufruf(karten, { headers: kopf(FREUNDE_PIN, 'mama') });
    const ids = r.body.karten.map((k) => k.id);
    expect(ids).toEqual(['apfel', 'klasse~erziehung', 'klasse~ergebnis']);
    const abo = r.body.karten.find((k) => k.id === 'klasse~ergebnis');
    expect(abo).toMatchObject({ abo: 'Víctor', aboGruppe: 'Deutschklasse', eigene: false });
    expect(abo).not.toHaveProperty('_aboNutzer');
    expect(abo).not.toHaveProperty('erstelltVon');
    expect(abo).not.toHaveProperty('meinAbo');
    const fuerVictor = await aufruf(karten, { headers: kopf(FREUNDE_PIN, 'victor') });
    expect(fuerVictor.body.karten.find((k) => k.id === 'klasse~ergebnis').meinAbo).toBe(true);
  });

  it('die Klasse sieht keine Karten der anderen Gruppe', async () => {
    const r = await aufruf(karten, { headers: kopf(KLASSE_PIN, 'maryna') });
    expect(r.body.karten.map((k) => k.id)).toEqual(['erziehung', 'ergebnis', 'geheim']);
  });

  it('Änderungen in der Klasse sind im Abo sofort sichtbar (keine Kopie)', async () => {
    const k = env.holen('karten.json');
    k.karten[0].bedeutung = 'Neu erklärt.';
    env.setzen('karten.json', k);
    _cacheLeeren();
    const r = await aufruf(karten, { headers: kopf(FREUNDE_PIN, 'mama') });
    expect(r.body.karten.find((x) => x.id === 'klasse~erziehung').bedeutung).toBe('Neu erklärt.');
  });

  it('abonnierte Karten kann man nicht bearbeiten oder löschen – auch nicht mit Leitungs-PIN', async () => {
    const neu = { wort: 'Erziehung', wortart: 'Nomen', artikel: 'die', plural: 'x', bedeutung: 'Geändert.', beispiele: ['Satz.'] };
    const put = await aufruf(karten, { method: 'PUT', query: { id: 'klasse~erziehung' }, body: { karte: neu }, headers: kopf(FREUNDE_LEITUNG, 'victor') });
    expect(put.status).toBe(403);
    const del = await aufruf(karten, { method: 'DELETE', query: { id: 'klasse~erziehung' }, headers: kopf(FREUNDE_LEITUNG, 'victor') });
    expect(del.status).toBe(403);
    expect(env.holen('karten.json').karten[0].bedeutung).toBe('Eine Erklärung.');
  });

  it('neue Karte geht in die karten.json der Gruppe; ein Wort aus dem Abo ist ein Duplikat', async () => {
    const neu = (wort) => ({ wort, wortart: 'Nomen', artikel: 'die', plural: 'x', bedeutung: 'Eine Erklärung.', beispiele: ['Ein Satz.'] });
    const r = await aufruf(karten, { method: 'POST', body: { karte: neu('Birne') }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(r.status).toBe(201);
    expect(env.holen('gruppen/freunde/karten.json').karten.map((k) => k.wort)).toEqual(['Apfel', 'Birne']);
    expect(env.holen('karten.json').karten).toHaveLength(3);
    expect(env.holen('gruppen/freunde/nutzer/mama.json').deck).toContain(r.body.karte.id);

    const dup = await aufruf(karten, { method: 'POST', body: { karte: neu('Erziehung') }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(dup.status).toBe(409);
    expect(dup.body.duplikat.id).toBe('klasse~erziehung');
  });

  it('beim Generieren wird ein Wort aus dem Abo als vorhandene Karte erkannt (keine KI)', async () => {
    const r = await aufruf(generieren, { method: 'POST', body: { eingabe: 'Erziehung' }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(r.body.duplikat.id).toBe('klasse~erziehung');
    expect(r.body.imDeck).toBe(false);
    expect(env.ki.aufrufe).toHaveLength(0);
  });
});

describe('Decks', () => {
  it('Víctor hat in der Gruppe automatisch sein Klassen-Deck', async () => {
    const r = await aufruf(nutzer, { query: { slug: 'victor' }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(r.body.deck).toEqual(['klasse~erziehung', 'klasse~ergebnis']);
    const liste = await aufruf(nutzer, { headers: kopf(FREUNDE_PIN, 'mama') });
    expect(liste.body.nutzer).toEqual([{ name: 'Mama', slug: 'mama', anzahl: 1 }, { name: 'Víctor', slug: 'victor', anzahl: 2 }]);
  });

  it('die Personenliste zeigt nur die eigene Gruppe', async () => {
    const r = await aufruf(nutzer, { headers: kopf(KLASSE_PIN, 'maryna') });
    expect(r.body.nutzer.map((n) => n.slug)).toEqual(['maryna', 'victor']);
  });

  it('man kann abonnierte Karten ins eigene Deck übernehmen, auch ganze Decks', async () => {
    const r = await aufruf(nutzer, { method: 'POST', body: { aktion: 'mehrere', ids: ['klasse~erziehung', 'klasse~ergebnis', 'klasse~geheim'] }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(r.body.hinzugefuegt).toBe(2); // «geheim» ist nicht in Víctors Deck → gehört nicht zum Abo
    expect(env.holen('gruppen/freunde/nutzer/mama.json').deck).toEqual(['apfel', 'klasse~erziehung', 'klasse~ergebnis']);
  });

  it('Fortschritt landet in der Datei der Gruppe', async () => {
    const z = { intervall: 1, ease: 2.5, faellig: '2026-12-12', letzte: '2026-12-11', erstmals: '2026-12-11', wiederholungen: 1, bewertung: 'mittel', ts: 5 };
    const r = await aufruf(fortschritt, { method: 'POST', body: { updates: { 'klasse~erziehung': z } }, headers: kopf(FREUNDE_PIN, 'victor') });
    expect(r.status).toBe(200);
    expect(env.holen('gruppen/freunde/nutzer/victor.json').fortschritt['klasse~erziehung'].ts).toBe(5);
    expect(env.holen('nutzer/victor.json').fortschritt).toBeUndefined();
  });
});

describe('Spiel pro Gruppe', () => {
  it('Ranglisten und Ziel gehören zur Gruppe; abonnierte Karten zählen im Spiel', async () => {
    const post = await aufruf(spiel, { method: 'POST', body: { deck: 'victor', modus: 'runde', antworten: [
      { id: 'klasse~erziehung', typ: 'artikel', gewaehlt: 'die', ms: 2000 },
      { id: 'klasse~ergebnis', typ: 'artikel', gewaehlt: 'das', ms: 2000 },
    ] }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(post.status).toBe(200);
    expect(post.body.ergebnis.richtig).toBe(2);

    const g = await aufruf(spiel, { query: { deck: 'alle', modus: 'runde' }, headers: kopf(FREUNDE_PIN, 'mama') });
    expect(g.body.klasse).toEqual({ richtig: 2, ziel: 300 });
    expect(g.body.gesamt.map((x) => x.slug)).toEqual(['mama']);
    expect(g.body.gesamtOhne.map((x) => x.slug)).toEqual(['victor']);

    const k = await aufruf(spiel, { query: { deck: 'alle', modus: 'runde' }, headers: kopf(KLASSE_PIN, 'maryna') });
    expect(k.body.klasse).toEqual({ richtig: 0, ziel: 1000 });
    expect(k.body.gesamtOhne.map((x) => x.slug)).toEqual(['maryna', 'victor']);
  });
});

describe('Schnupperrunde: Karten nur mit PIN', () => {
  it('ohne Namen darf man die Karten der Gruppe lesen, aber nichts ändern', async () => {
    const r = await aufruf(karten, { headers: { 'x-pin': KLASSE_PIN } });
    expect(r.status).toBe(200);
    expect(r.body.karten.map((k) => k.id)).toEqual(['erziehung', 'ergebnis', 'geheim']);
    expect(r.body.karten.every((k) => k.eigene === false && !('erstelltVon' in k))).toBe(true);
    const neu = { wort: 'Birne', wortart: 'Nomen', artikel: 'die', plural: 'x', bedeutung: 'Eine Erklärung.', beispiele: ['Ein Satz.'] };
    expect((await aufruf(karten, { method: 'POST', body: { karte: neu }, headers: { 'x-pin': KLASSE_PIN } })).status).toBe(401);
    expect((await aufruf(nutzer, { headers: { 'x-pin': KLASSE_PIN } })).status).toBe(401);
    expect((await aufruf(spiel, { query: { deck: 'alle' }, headers: { 'x-pin': KLASSE_PIN } })).status).toBe(401);
  });
  it('mit falschem PIN gibt es nichts', async () => {
    const r = await aufruf(karten, { headers: { 'x-pin': '0000' } });
    expect(r.status).toBe(401);
  });
});

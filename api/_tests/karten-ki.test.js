import { describe, it, expect, beforeEach } from 'vitest';
import { fakeUmgebung, aufruf } from './fake.js';
import { _cacheLeeren } from '../_lib/github.js';
import { heuteZuerich } from '../_lib/heute.js';
import generieren from '../generieren.js';
import karten from '../karten.js';

const ANNA = { 'x-pin': '1234', 'x-nutzer': 'anna' };
const BEN = { 'x-pin': '1234', 'x-nutzer': 'ben' };
const LEHRERIN = { 'x-pin': '987654', 'x-nutzer': 'frau-meier' };

const ERZIEHUNG = { id: 'erziehung', schluessel: 'erziehung', wort: 'Erziehung', wortart: 'Nomen', merkmale: [], artikel: 'die', plural: 'kein Plural',
  formen: null, rektion: null, bedeutung: 'Eltern zeigen Kindern, wie man sich verhält.', beispiele: ['a', 'b'],
  luecke: { satz: 'Gute ___ braucht Zeit.', loesung: 'Erziehung' }, aehnlich: [], gegenteil: [], wortfamilie: [], achtung: null,
  erstelltVon: 'victor', erstelltAm: '2026-12-10', geaendertAm: '2026-12-10' };

const KI_VERABREDEN = {
  wort: 'sich verabreden', wortart: 'Verb', merkmale: ['reflexiv'], artikel: null, plural: null,
  formen: 'verabredet sich – verabredete sich – hat sich verabredet', rektion: 'sich mit jdm. (Dat.) verabreden',
  bedeutung: 'Mit einer Person einen Termin ausmachen, um sich zu treffen.',
  beispiele: ['Ich verabrede mich mit Anna.', 'Wir haben uns für Samstag verabredet.'],
  luecke: { satz: 'Wir haben uns für Freitag ___.', loesung: 'verabredet' },
  aehnlich: ['sich treffen'], gegenteil: [], wortfamilie: ['die Verabredung'], achtung: null, hinweis: null,
};

let env;
beforeEach(() => {
  Object.assign(process.env, { DATA_REPO: 'x/y', DATA_BRANCH: 'test', GITHUB_TOKEN: 't', CLASS_PIN: '1234', TEACHER_PIN: '987654',
    ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: 'claude-haiku-5-5', DAILY_CARD_LIMIT: '20' });
  _cacheLeeren();
  env = fakeUmgebung();
  env.setzen('karten.json', { version: 1, karten: [ERZIEHUNG] });
  env.setzen('nutzer/anna.json', { name: 'Anna', slug: 'anna', deck: [], fortschritt: {}, nutzung: { datum: null, anzahl: 0 } });
  env.setzen('nutzer/ben.json', { name: 'Ben', slug: 'ben', deck: [], fortschritt: {}, nutzung: { datum: null, anzahl: 0 } });
  env.setzen('nutzer/victor.json', { name: 'Víctor', slug: 'victor', deck: ['erziehung'], fortschritt: {} });
});

describe('POST /api/generieren', () => {
  it('meldet ein Duplikat ohne KI-Aufruf', async () => {
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'die Erziehung' } });
    expect(r.body.duplikat.id).toBe('erziehung');
    expect(r.body.duplikat.erstelltVon).toBeUndefined();
    expect(r.body.imDeck).toBe(false);
    expect(env.ki.aufrufe).toHaveLength(0);
  });

  it('erstellt einen Entwurf und zählt die Nutzung', async () => {
    env.ki.antworten.push(KI_VERABREDEN);
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'sich verabreden' } });
    expect(r.status).toBe(200);
    expect(r.body.entwurf.wort).toBe('sich verabreden');
    expect(r.body.restHeute).toBe(19);
    expect(env.holen('nutzer/anna.json').nutzung).toEqual({ datum: heuteZuerich(), anzahl: 1 });
    const aufruf1 = env.ki.aufrufe[0];
    expect(aufruf1.tool_choice).toEqual({ type: 'tool', name: 'karte_erstellen' });
    expect(aufruf1.messages[0].content).toBe('Eingabe: sich verabreden');
    expect(aufruf1.model).toBe('claude-haiku-5-5');
  });

  it('fragt nochmals, wenn die Erklärung das Wort verrät', async () => {
    env.ki.antworten.push({ ...KI_VERABREDEN, bedeutung: 'Wenn man sich verabredet, macht man einen Termin.' }, KI_VERABREDEN);
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'sich verabreden' } });
    expect(env.ki.aufrufe).toHaveLength(2);
    expect(env.ki.aufrufe[1].messages[0].content).toMatch(/enthielt das Wort/);
    expect(r.body.entwurf.bedeutung).toBe(KI_VERABREDEN.bedeutung);
  });

  it('erkennt ein Duplikat nach der Normalisierung durch die KI', async () => {
    env.ki.antworten.push({ ...KI_VERABREDEN, wort: 'Erziehung', wortart: 'Nomen', artikel: 'die', plural: 'kein Plural', merkmale: [] });
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'Erzihung' } });
    expect(r.body.duplikat.id).toBe('erziehung');
  });

  it('stoppt beim Tageslimit', async () => {
    env.setzen('nutzer/anna.json', { name: 'Anna', slug: 'anna', deck: [], nutzung: { datum: heuteZuerich(), anzahl: 20 } });
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'sich verabreden' } });
    expect(r.status).toBe(429);
    expect(env.ki.aufrufe).toHaveLength(0);
  });

  it('kein Limit für die Lehrperson', async () => {
    env.setzen('nutzer/frau-meier.json', { name: 'Frau Meier', slug: 'frau-meier', deck: [], nutzung: { datum: heuteZuerich(), anzahl: 99 } });
    env.ki.antworten.push(KI_VERABREDEN);
    const r = await aufruf(generieren, { method: 'POST', headers: LEHRERIN, body: { eingabe: 'sich verabreden' } });
    expect(r.body.restHeute).toBeNull();
  });

  it('meldet einen KI-Fehler verständlich', async () => {
    const r = await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'sich verabreden' } });
    expect(r.status).toBe(502);
    expect(r.body.fehler).toMatch(/KI/);
  });
});

describe('POST/PUT/DELETE /api/karten', () => {
  const neueKarte = () => { const { hinweis, ...k } = KI_VERABREDEN; return k; };

  it('speichert eine neue Karte und legt sie ins eigene Deck', async () => {
    const r = await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: neueKarte() } });
    expect(r.status).toBe(201);
    expect(r.body.karte).toMatchObject({ id: 'verabreden', schluessel: 'verabreden', eigene: true });
    const gespeichert = env.holen('karten.json').karten.find((k) => k.id === 'verabreden');
    expect(gespeichert.erstelltVon).toBe('anna');
    expect(env.holen('nutzer/anna.json').deck).toEqual(['verabreden']);
  });

  it('lehnt Duplikate mit 409 ab', async () => {
    const r = await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: { ...ERZIEHUNG, wort: 'die Erziehung' } } });
    expect(r.status).toBe(409);
    expect(r.body.duplikat.id).toBe('erziehung');
  });

  it('lehnt ungültige Karten ab', async () => {
    const r = await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: { wort: 'Haus', wortart: 'Nomen', bedeutung: 'x', beispiele: ['y'] } } });
    expect(r.status).toBe(400);
    expect(r.body.fehler).toMatch(/Artikel/);
  });

  it('nur die Erstellerin oder die Lehrperson darf bearbeiten', async () => {
    await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: neueKarte() } });
    const geaendert = { ...neueKarte(), bedeutung: 'Einen Termin zum Treffen ausmachen.' };
    expect((await aufruf(karten, { method: 'PUT', headers: BEN, query: { id: 'verabreden' }, body: { karte: geaendert } })).status).toBe(403);
    const r = await aufruf(karten, { method: 'PUT', headers: ANNA, query: { id: 'verabreden' }, body: { karte: geaendert } });
    expect(r.body.karte.bedeutung).toBe('Einen Termin zum Treffen ausmachen.');
    expect((await aufruf(karten, { method: 'PUT', headers: LEHRERIN, query: { id: 'erziehung' }, body: { karte: { ...ERZIEHUNG } } })).status).toBe(200);
  });

  it('Bearbeiten darf kein Duplikat erzeugen', async () => {
    await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: neueKarte() } });
    const r = await aufruf(karten, { method: 'PUT', headers: ANNA, query: { id: 'verabreden' },
      body: { karte: { ...ERZIEHUNG } } });
    expect(r.status).toBe(409);
  });

  it('Löschen: haben andere die Karte, wird sie nur aus dem eigenen Deck entfernt', async () => {
    await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: neueKarte() } });
    env.setzen('nutzer/ben.json', { name: 'Ben', slug: 'ben', deck: ['verabreden'] });
    const r = await aufruf(karten, { method: 'DELETE', headers: ANNA, query: { id: 'verabreden' } });
    expect(r.body).toEqual({ geloescht: false, ausDeckEntfernt: true });
    expect(env.holen('karten.json').karten.some((k) => k.id === 'verabreden')).toBe(true);
    expect(env.holen('nutzer/anna.json').deck).toEqual([]);
  });

  it('Löschen: niemand sonst hat sie → ganz weg', async () => {
    await aufruf(karten, { method: 'POST', headers: ANNA, body: { karte: neueKarte() } });
    const r = await aufruf(karten, { method: 'DELETE', headers: ANNA, query: { id: 'verabreden' } });
    expect(r.body).toEqual({ geloescht: true });
    expect(env.holen('karten.json').karten.some((k) => k.id === 'verabreden')).toBe(false);
  });

  it('fremde Karten darf eine Lernende nicht löschen, die Lehrperson schon', async () => {
    expect((await aufruf(karten, { method: 'DELETE', headers: ANNA, query: { id: 'erziehung' } })).status).toBe(403);
    expect((await aufruf(karten, { method: 'DELETE', headers: LEHRERIN, query: { id: 'erziehung' } })).body).toEqual({ geloescht: true });
  });
});

describe('Anfrage an Anthropic', () => {
  it('schickt keine veralteten Parameter (temperature)', async () => {
    env.ki.antworten.push(KI_VERABREDEN);
    await aufruf(generieren, { method: 'POST', headers: ANNA, body: { eingabe: 'sich verabreden' } });
    expect(env.ki.aufrufe[0]).not.toHaveProperty('temperature');
    expect(env.ki.aufrufe[0].max_tokens).toBe(1000);
  });
});

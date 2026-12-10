// Tests der API mit einem gefälschten GitHub (alles im Speicher, kein Netz).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import login from '../login.js';
import karten from '../karten.js';
import nutzer from '../nutzer.js';
import fortschritt, { mischen } from '../fortschritt.js';
import { _cacheLeeren, aktualisieren } from '../_lib/github.js';

let dateien; // pfad → { text, sha }
let schreibKonflikte = 0;

function fakeGithub() {
  let shaZaehler = 1;
  dateien = new Map();
  global.fetch = vi.fn(async (url, opts = {}) => {
    const pfad = decodeURI(new URL(url).pathname.split('/contents/')[1]);
    const antwort = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (!opts.method || opts.method === 'GET') {
      const d = dateien.get(pfad);
      if (!d) {
        const imOrdner = [...dateien.keys()].filter((k) => k.startsWith(pfad + '/')).map((k) => ({ type: 'file', name: k.slice(pfad.length + 1) }));
        return imOrdner.length ? antwort(200, imOrdner) : antwort(404, {});
      }
      return antwort(200, { content: Buffer.from(d.text).toString('base64'), encoding: 'base64', sha: d.sha });
    }
    if (opts.method === 'PUT') {
      const body = JSON.parse(opts.body);
      const d = dateien.get(pfad);
      if (schreibKonflikte > 0) { schreibKonflikte--; return antwort(409, {}); }
      if ((d && body.sha !== d.sha) || (!d && body.sha)) return antwort(409, {});
      const sha = `sha${shaZaehler++}`;
      dateien.set(pfad, { text: Buffer.from(body.content, 'base64').toString('utf8'), sha });
      return antwort(200, { content: { sha } });
    }
    return antwort(405, {});
  });
}

function aufruf(handler, { method = 'GET', body, headers = {}, query = {} } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headersSent: false, _headers: {},
      status(c) { this.statusCode = c; return this; },
      setHeader(k, v) { this._headers[k] = v; },
      json(b) { this.headersSent = true; resolve({ status: this.statusCode, body: b }); },
    };
    handler({ method, body, headers, query }, res);
  });
}

beforeEach(() => {
  vi.useRealTimers();
  Object.assign(process.env, { DATA_REPO: 'x/y', DATA_BRANCH: 'test', GITHUB_TOKEN: 't', CLASS_PIN: '1234', TEACHER_PIN: '987654' });
  _cacheLeeren();
  fakeGithub();
  dateien.set('karten.json', {
    sha: 'k1',
    text: JSON.stringify({ version: 1, karten: [
      { id: 'erziehung', wort: 'Erziehung', erstelltVon: 'victor' },
      { id: 'geduld', wort: 'Geduld', erstelltVon: 'anna' },
    ] }),
  });
});

describe('POST /api/login', () => {
  it('lehnt einen falschen PIN ab', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: '0000', name: 'Anna' } });
    expect(r.status).toBe(401);
  });

  it('legt eine neue Person an', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: '1234', name: 'Anna' } });
    expect(r.body).toMatchObject({ existiert: false, bestaetigt: true, slug: 'anna', rolle: 'schueler' });
    expect(JSON.parse(dateien.get('nutzer/anna.json').text)).toMatchObject({ name: 'Anna', deck: [] });
  });

  it('fragt nach, wenn es den Namen schon gibt', async () => {
    dateien.set('nutzer/victor.json', { sha: 'v1', text: JSON.stringify({ name: 'Víctor', slug: 'victor', deck: ['erziehung'] }) });
    const r1 = await aufruf(login, { method: 'POST', body: { pin: '1234', name: 'victor' } });
    expect(r1.body).toMatchObject({ existiert: true, bestaetigt: false, name: 'Víctor' });
    const r2 = await aufruf(login, { method: 'POST', body: { pin: '1234', name: 'victor', bestaetigt: true } });
    expect(r2.body).toMatchObject({ bestaetigt: true, slug: 'victor' });
    // Bestehende Datei wurde nicht überschrieben
    expect(JSON.parse(dateien.get('nutzer/victor.json').text).deck).toEqual(['erziehung']);
  });

  it('erkennt den Lehrer-PIN', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: '987654', name: 'Frau Meier' } });
    expect(r.body.rolle).toBe('lehrerin');
  });

  it('lehnt ungültige Namen ab', async () => {
    const r = await aufruf(login, { method: 'POST', body: { pin: '1234', name: '<b>' } });
    expect(r.status).toBe(400);
  });
});

describe('GET /api/karten', () => {
  it('versteckt erstelltVon für Lernende und setzt «eigene»', async () => {
    const r = await aufruf(karten, { headers: { 'x-pin': '1234', 'x-nutzer': 'anna' } });
    expect(r.status).toBe(200);
    expect(r.body.karten).toEqual([
      { id: 'erziehung', wort: 'Erziehung', eigene: false },
      { id: 'geduld', wort: 'Geduld', eigene: true },
    ]);
  });

  it('zeigt der Lehrperson erstelltVon', async () => {
    const r = await aufruf(karten, { headers: { 'x-pin': '987654', 'x-nutzer': 'frau-meier' } });
    expect(r.body.karten[0].erstelltVon).toBe('victor');
  });

  it('verlangt einen gültigen PIN', async () => {
    const r = await aufruf(karten, { headers: { 'x-pin': '1111', 'x-nutzer': 'anna' } });
    expect(r.status).toBe(401);
  });
});

describe('aktualisieren', () => {
  it('versucht es bei einem Konflikt nochmals', async () => {
    schreibKonflikte = 2;
    const neu = await aktualisieren('karten.json', (d) => ({ ...d, version: 2 }), 'test');
    expect(neu.version).toBe(2);
    expect(JSON.parse(dateien.get('karten.json').text).version).toBe(2);
  });
});

const ANNA = { 'x-pin': '1234', 'x-nutzer': 'anna' };
const ZUSTAND = { intervall: 2, ease: 2.5, faellig: '2026-12-12', wiederholungen: 1, letzte: '2026-12-10', erstmals: '2026-12-10', bewertung: 'mittel', ts: 100 };

describe('/api/nutzer', () => {
  beforeEach(() => {
    dateien.set('nutzer/anna.json', { sha: 'a1', text: JSON.stringify({ name: 'Anna', slug: 'anna', deck: ['geduld'], fortschritt: { geduld: ZUSTAND } }) });
    dateien.set('nutzer/victor.json', { sha: 'v1', text: JSON.stringify({ name: 'Víctor', slug: 'victor', deck: ['erziehung', 'geduld'], fortschritt: { geduld: ZUSTAND } }) });
  });

  it('listet alle Personen mit Anzahl Karten', async () => {
    const r = await aufruf(nutzer, { headers: ANNA });
    expect(r.body.nutzer).toEqual([{ name: 'Anna', slug: 'anna', anzahl: 1 }, { name: 'Víctor', slug: 'victor', anzahl: 2 }]);
  });

  it('zeigt den eigenen Fortschritt, aber nicht den anderer', async () => {
    const eigen = await aufruf(nutzer, { headers: ANNA, query: { slug: 'anna' } });
    expect(eigen.body.fortschritt.geduld).toBeTruthy();
    expect(eigen.body.einstellungen).toEqual({ neuProTag: 10, kartenProTag: 20 });
    const fremd = await aufruf(nutzer, { headers: ANNA, query: { slug: 'victor' } });
    expect(fremd.body).toEqual({ name: 'Víctor', slug: 'victor', deck: ['erziehung', 'geduld'] });
  });

  it('fügt Karten zum eigenen Deck hinzu und entfernt sie', async () => {
    let r = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'hinzufuegen', id: 'erziehung' } });
    expect(r.body.deck).toEqual(['geduld', 'erziehung']);
    r = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'hinzufuegen', id: 'erziehung' } });
    expect(r.body.deck).toEqual(['geduld', 'erziehung']);
    r = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'entfernen', id: 'geduld' } });
    expect(r.body.deck).toEqual(['erziehung']);
    expect(JSON.parse(dateien.get('nutzer/victor.json').text).deck).toEqual(['erziehung', 'geduld']);
  });

  it('fügt mehrere Karten auf einmal hinzu (Reihenfolge bleibt, unbekannte und doppelte werden ignoriert)', async () => {
    const r = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'mehrere', ids: ['erziehung', 'gibtsnicht', 'geduld', 'erziehung'] } });
    expect(r.body).toEqual({ deck: ['geduld', 'erziehung'], hinzugefuegt: 1 });
    const r2 = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'mehrere', ids: ['erziehung'] } });
    expect(r2.body.hinzugefuegt).toBe(0);
  });

  it('lehnt unbekannte Karten ab', async () => {
    const r = await aufruf(nutzer, { method: 'POST', headers: ANNA, body: { aktion: 'hinzufuegen', id: 'gibtsnicht' } });
    expect(r.status).toBe(404);
  });
});

describe('/api/fortschritt', () => {
  beforeEach(() => {
    dateien.set('nutzer/anna.json', { sha: 'a1', text: JSON.stringify({ name: 'Anna', slug: 'anna', deck: ['geduld', 'erziehung'], fortschritt: { geduld: ZUSTAND } }) });
  });

  it('mischt nach ts und ignoriert ungültige Zustände', () => {
    const { neu, geaendert } = mischen({ geduld: ZUSTAND }, {
      geduld: { ...ZUSTAND, ts: 50, intervall: 99 },          // älter → ignoriert
      erziehung: { ...ZUSTAND, ts: 200, bewertung: 'leicht' }, // neu
      kaputt: { intervall: 'x' },                               // ungültig
    });
    expect(geaendert).toBe(1);
    expect(neu.geduld.intervall).toBe(2);
    expect(neu.erziehung.bewertung).toBe('leicht');
    expect(neu.kaputt).toBeUndefined();
  });

  it('speichert den Fortschritt in der eigenen Datei', async () => {
    const r = await aufruf(fortschritt, { method: 'POST', headers: ANNA, body: { updates: { erziehung: { ...ZUSTAND, ts: 300 } } } });
    expect(r.body.gespeichert).toBe(1);
    expect(JSON.parse(dateien.get('nutzer/anna.json').text).fortschritt.erziehung.ts).toBe(300);
  });
});

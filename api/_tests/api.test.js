// Tests der API mit einem gefälschten GitHub (alles im Speicher, kein Netz).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import login from '../login.js';
import karten from '../karten.js';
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
      if (!d) return antwort(404, {});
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

function aufruf(handler, { method = 'GET', body, headers = {} } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headersSent: false, _headers: {},
      status(c) { this.statusCode = c; return this; },
      setHeader(k, v) { this._headers[k] = v; },
      json(b) { this.headersSent = true; resolve({ status: this.statusCode, body: b }); },
    };
    handler({ method, body, headers }, res);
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

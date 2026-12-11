// Lokaler Testserver OHNE Geheimnisse: dient dist/ aus und beantwortet /api/* mit den echten Handlern,
// aber mit einem gefälschten GitHub im Speicher (Startdaten aus ../wortschatz-daten oder DATEN_ORDNER).
// Nichts wird nach GitHub geschrieben. Start: npm run build && npm run mock  → http://localhost:4173
// PINs im Mock: Klasse 1234, Lehrperson 987654.
import http from 'node:http';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const WURZEL = resolve(import.meta.dirname, '..');
const DATEN = resolve(process.env.DATEN_ORDNER || join(WURZEL, '..', 'wortschatz-daten'));
Object.assign(process.env, { DATA_REPO: 'mock/daten', DATA_BRANCH: 'test', GITHUB_TOKEN: 'mock', CLASS_PIN: process.env.MOCK_CLASS_PIN || '1234', TEACHER_PIN: '987654', ANTHROPIC_API_KEY: 'mock', DAILY_CARD_LIMIT: '20', NEW_CARDS_PER_DAY: '10' });

// --- gefälschtes GitHub ---
const dateien = new Map();
let sha = 1;
function einlesen(ordner, prefix = '') {
  if (!existsSync(ordner)) return;
  for (const name of readdirSync(ordner)) {
    if (name.startsWith('.')) continue;
    const p = join(ordner, name);
    if (statSync(p).isDirectory()) einlesen(p, `${prefix}${name}/`);
    else if (name.endsWith('.json')) dateien.set(prefix + name, { text: readFileSync(p, 'utf8'), sha: `s${sha++}` });
  }
}
einlesen(DATEN);
console.log(`Mock-Daten: ${dateien.size} Dateien aus ${DATEN}`);

const echtesFetch = globalThis.fetch;
// Gefälschte KI: baut aus der Eingabe eine plausible Karte (nur für die Oberfläche).
function fakeKi(opts) {
  const eingabe = JSON.parse(opts.body).messages[0].content.split('\n')[0].replace('Eingabe: ', '').trim();
  const nomen = /^[A-ZÄÖÜ]/.test(eingabe) || /^(der|die|das) /i.test(eingabe);
  const wort = eingabe.replace(/^(der|die|das) /i, '');
  const input = nomen
    ? { wort, wortart: 'Nomen', merkmale: [], artikel: 'die', plural: `die ${wort}en`, formen: null, rektion: null,
        bedeutung: 'Eine Erklärung in einfachem Deutsch (Mock).', beispiele: [`Das ist ein Satz mit ${wort}.`, `Noch ein Satz mit ${wort}.`],
        luecke: { satz: 'Hier ist ein Satz mit einer ___.', loesung: wort }, aehnlich: ['etwas Ähnliches'], gegenteil: [], wortfamilie: [], achtung: null, hinweis: null }
    : { wort: eingabe, wortart: 'Verb', merkmale: ['reflexiv'], artikel: null, plural: null, formen: 'macht – machte – hat gemacht',
        rektion: 'sich mit jdm. (Dat.) …', bedeutung: 'Mit einer Person einen Termin ausmachen (Mock).',
        beispiele: ['Ich treffe mich mit Anna.', 'Wir haben uns für Samstag getroffen.'],
        luecke: { satz: 'Wir haben uns für Freitag ___.', loesung: 'getroffen' }, aehnlich: ['sich treffen'], gegenteil: [], wortfamilie: [], achtung: 'Ein Hinweis (Mock).', hinweis: null };
  return new Response(JSON.stringify({ content: [{ type: 'tool_use', name: 'karte_erstellen', input }] }), { status: 200 });
}

globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.hostname === 'api.anthropic.com') { await new Promise((r) => setTimeout(r, 800)); return fakeKi(opts); }
  if (u.hostname !== 'api.github.com') return echtesFetch(url, opts);
  const pfad = decodeURI(u.pathname.split('/contents/')[1] ?? '');
  const antwort = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (!opts.method || opts.method === 'GET') {
    const d = dateien.get(pfad);
    if (d) return antwort(200, { content: Buffer.from(d.text).toString('base64'), encoding: 'base64', sha: d.sha });
    const imOrdner = [...dateien.keys()].filter((k) => k.startsWith(pfad + '/')).map((k) => ({ type: 'file', name: k.slice(pfad.length + 1) }));
    return imOrdner.length ? antwort(200, imOrdner) : antwort(404, {});
  }
  if (opts.method === 'PUT') {
    const body = JSON.parse(opts.body);
    const d = dateien.get(pfad);
    if ((d && body.sha !== d.sha) || (!d && body.sha)) return antwort(409, {});
    const neu = `s${sha++}`;
    dateien.set(pfad, { text: Buffer.from(body.content, 'base64').toString('utf8'), sha: neu });
    console.log(`  [mock-github] ${body.message}`);
    return antwort(200, { content: { sha: neu } });
  }
  return antwort(405, {});
};

// --- Server ---
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z]/g, '');
    const datei = join(WURZEL, 'api', `${name}.js`);
    if (!existsSync(datei)) { res.writeHead(404).end(); return; }
    let roh = '';
    for await (const teil of req) roh += teil;
    const anfrage = { method: req.method, headers: req.headers, query: Object.fromEntries(url.searchParams), body: roh ? JSON.parse(roh) : undefined };
    const antwort = {
      headersSent: false,
      status(c) { res.statusCode = c; return this; },
      setHeader(k, v) { res.setHeader(k, v); },
      json(b) { this.headersSent = true; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); },
    };
    const { default: handler } = await import(datei);
    await handler(anfrage, antwort);
    return;
  }
  let pfad = join(WURZEL, 'dist', url.pathname);
  if (!existsSync(pfad) || statSync(pfad).isDirectory()) pfad = join(WURZEL, 'dist', 'index.html');
  res.writeHead(200, { 'Content-Type': TYPEN[extname(pfad)] || 'application/octet-stream' });
  res.end(readFileSync(pfad));
}).listen(4173, () => console.log('Mock-Server: http://localhost:4173  (PIN Klasse 1234, Lehrperson 987654)'));

// Gefälschtes GitHub + Anthropic für API-Tests (alles im Speicher).
import { vi } from 'vitest';

export function fakeUmgebung() {
  const dateien = new Map();
  const ki = { antworten: [], aufrufe: [] };
  let sha = 1;
  const antwort = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

  global.fetch = vi.fn(async (url, opts = {}) => {
    const u = new URL(url);
    if (u.hostname === 'api.anthropic.com') {
      const body = JSON.parse(opts.body);
      ki.aufrufe.push(body);
      const naechste = ki.antworten.shift();
      if (!naechste) return antwort(500, { error: 'keine Antwort vorbereitet' });
      return antwort(200, { content: [{ type: 'tool_use', name: 'karte_erstellen', input: naechste }] });
    }
    const pfad = decodeURI(u.pathname.split('/contents/')[1]);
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
      if ((d && body.sha !== d.sha) || (!d && body.sha)) return antwort(409, {});
      const neu = `s${sha++}`;
      dateien.set(pfad, { text: Buffer.from(body.content, 'base64').toString('utf8'), sha: neu });
      return antwort(200, { content: { sha: neu } });
    }
    return antwort(405, {});
  });

  const setzen = (pfad, daten) => dateien.set(pfad, { text: JSON.stringify(daten), sha: `s${sha++}` });
  const holen = (pfad) => (dateien.has(pfad) ? JSON.parse(dateien.get(pfad).text) : null);
  return { dateien, ki, setzen, holen };
}

export function aufruf(handler, { method = 'GET', body, headers = {}, query = {} } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headersSent: false,
      status(c) { this.statusCode = c; return this; },
      setHeader() {},
      json(b) { this.headersSent = true; resolve({ status: this.statusCode, body: b }); },
    };
    handler({ method, body, headers, query }, res);
  });
}

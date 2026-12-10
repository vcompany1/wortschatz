// Lesen und Schreiben der JSON-Dateien im Daten-Repo über die GitHub Contents API (SPEC §6).

const API = 'https://api.github.com';
const CACHE_MS = 10_000;
const cache = new Map(); // pfad → { zeit, data, sha }

function konfig() {
  const repo = process.env.DATA_REPO;
  const branch = process.env.DATA_BRANCH || 'main';
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('DATA_REPO oder GITHUB_TOKEN fehlt');
  return { repo, branch, token };
}

function headers(token, accept = 'application/vnd.github+json') {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'wortschatz-app',
  };
}

export class KonfliktFehler extends Error {}

/** Liest eine JSON-Datei. Gibt { data, sha } zurück oder null, wenn sie nicht existiert. */
export async function lesen(pfad, { frisch = false } = {}) {
  const hit = cache.get(pfad);
  if (!frisch && hit && Date.now() - hit.zeit < CACHE_MS) return { data: hit.data, sha: hit.sha };

  const { repo, branch, token } = konfig();
  const url = `${API}/repos/${repo}/contents/${encodeURI(pfad)}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: headers(token) });
  if (res.status === 404) { cache.delete(pfad); return null; }
  if (!res.ok) throw new Error(`GitHub lesen ${pfad}: ${res.status}`);
  const meta = await res.json();

  let text;
  if (meta.content && meta.encoding === 'base64') {
    text = Buffer.from(meta.content, 'base64').toString('utf8');
  } else {
    // Dateien über 1 MB: Inhalt separat als Rohdaten holen.
    const raw = await fetch(url, { headers: headers(token, 'application/vnd.github.raw+json') });
    if (!raw.ok) throw new Error(`GitHub lesen (raw) ${pfad}: ${raw.status}`);
    text = await raw.text();
  }
  const data = JSON.parse(text);
  cache.set(pfad, { zeit: Date.now(), data, sha: meta.sha });
  return { data, sha: meta.sha };
}

/** Schreibt eine JSON-Datei. sha = null für neue Dateien. Wirft KonfliktFehler bei veraltetem sha. */
export async function schreiben(pfad, data, sha, nachricht) {
  const { repo, branch, token } = konfig();
  const body = {
    message: nachricht,
    content: Buffer.from(JSON.stringify(data, null, 2) + '\n', 'utf8').toString('base64'),
    branch,
    ...(sha ? { sha } : {}),
  };
  const res = await fetch(`${API}/repos/${repo}/contents/${encodeURI(pfad)}`, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 409 || res.status === 422) {
    cache.delete(pfad);
    throw new KonfliktFehler(`Konflikt beim Schreiben von ${pfad}`);
  }
  if (!res.ok) throw new Error(`GitHub schreiben ${pfad}: ${res.status}`);
  const out = await res.json();
  cache.set(pfad, { zeit: Date.now(), data, sha: out.content.sha });
  return out.content.sha;
}

/**
 * Liest → ändert → schreibt, mit bis zu 3 Versuchen bei Konflikten.
 * aendern(data | null) gibt die neuen Daten zurück, oder undefined für «nichts schreiben».
 * Gibt die (neuen) Daten zurück.
 */
export async function aktualisieren(pfad, aendern, nachricht) {
  for (let versuch = 1; ; versuch++) {
    const aktuell = await lesen(pfad, { frisch: true });
    const neu = await aendern(aktuell ? structuredClone(aktuell.data) : null);
    if (neu === undefined) return aktuell?.data ?? null;
    try {
      await schreiben(pfad, neu, aktuell?.sha ?? null, nachricht);
      return neu;
    } catch (e) {
      if (!(e instanceof KonfliktFehler) || versuch >= 3) throw e;
    }
  }
}

/** Listet die Dateinamen in einem Ordner (z. B. «nutzer»). */
export async function auflisten(ordner) {
  const { repo, branch, token } = konfig();
  const res = await fetch(`${API}/repos/${repo}/contents/${encodeURI(ordner)}?ref=${encodeURIComponent(branch)}`,
    { headers: headers(token) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`GitHub auflisten ${ordner}: ${res.status}`);
  return (await res.json()).filter((e) => e.type === 'file').map((e) => e.name);
}

export function _cacheLeeren() { cache.clear(); }

// Aufruf der Anthropic API für die Rückseite einer Karte (docs/PROMPT.md).
import { SYSTEM_PROMPT, WERKZEUG } from './prompt.js';
import { karteBereinigen, verraetWort } from '../../src/lib/karte.js';

const URL_API = 'https://api.anthropic.com/v1/messages';

async function rufen(nachricht) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY fehlt');
  const res = await fetch(URL_API, {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 1000,
      temperature: 0.3,
      system: SYSTEM_PROMPT,
      tools: [WERKZEUG],
      tool_choice: { type: 'tool', name: WERKZEUG.name },
      messages: [{ role: 'user', content: nachricht }],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const e = new Error(`Anthropic ${res.status}: ${text.slice(0, 300)}`);
    e.status = res.status;
    throw e;
  }
  const daten = await res.json();
  const werkzeug = daten.content?.find((c) => c.type === 'tool_use' && c.name === WERKZEUG.name);
  if (!werkzeug) throw new Error('Anthropic: keine Werkzeug-Antwort');
  return werkzeug.input;
}

/**
 * Erstellt einen Kartenentwurf. Gibt { entwurf, hinweis } zurück.
 * Wiederholt einmal, wenn bei einem Nomen Artikel/Plural fehlen oder die Erklärung das Wort verrät.
 */
export async function entwurfErstellen(eingabe, { neu = false } = {}) {
  let nachricht = `Eingabe: ${eingabe}`;
  if (neu) nachricht += '\nErstelle eine neue Version mit anderen Beispielsätzen.';

  let roh = await rufen(nachricht);
  let { karte, fehler } = karteBereinigen(roh);

  const verraet = !fehler && karte.luecke && verraetWort(karte.bedeutung, karte.wort);
  if (fehler || verraet) {
    const zusatz = verraet
      ? '\nDie Erklärung enthielt das Wort. Bitte ohne das Wort und ohne Wörter derselben Familie.'
      : `\nAchtung: ${fehler}`;
    roh = await rufen(nachricht + zusatz);
    ({ karte, fehler } = karteBereinigen(roh));
  }
  if (fehler) throw new Error(`Entwurf ungültig: ${fehler}`);

  const hinweis = typeof roh.hinweis === 'string' && roh.hinweis.trim() ? roh.hinweis.trim().replace(/ß/g, 'ss') : null;
  return { entwurf: karte, hinweis };
}

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SYSTEM_PROMPT, WERKZEUG } from '../_lib/prompt.js';

// Vertrag: der Prompt im Code ist genau der aus docs/PROMPT.md.
const md = readFileSync(new URL('../../docs/PROMPT.md', import.meta.url), 'utf8');

describe('Prompt = docs/PROMPT.md', () => {
  it('System-Prompt', () => {
    const block = md.match(/## System prompt\n\n```text\n([\s\S]*?)```/)[1].replace(/\n$/, '');
    expect(SYSTEM_PROMPT).toBe(block);
  });
  it('Werkzeug', () => {
    const block = JSON.parse(md.match(/```json\n([\s\S]*?)```/)[1]);
    expect(WERKZEUG).toEqual(block);
  });
  it('Werkzeug kennt alle Inhaltsfelder der Karte', async () => {
    const { INHALT_FELDER } = await import('../../src/lib/karte.js');
    for (const f of INHALT_FELDER) expect(Object.keys(WERKZEUG.input_schema.properties)).toContain(f);
  });
});

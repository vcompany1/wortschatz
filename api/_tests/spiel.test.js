import { describe, it, expect, beforeEach } from 'vitest';
import { fakeUmgebung, aufruf } from './fake.js';
import { _cacheLeeren } from '../_lib/github.js';
import { heuteZuerich } from '../_lib/heute.js';
import { kalenderwoche } from '../../src/lib/spiel.js';
import spiel from '../spiel.js';

const ANNA = { 'x-pin': '1234', 'x-nutzer': 'anna' };
const BEN = { 'x-pin': '1234', 'x-nutzer': 'ben' };
const KW = () => kalenderwoche(heuteZuerich());

const karte = (id, wort, artikel) => ({ id, wort, wortart: 'Nomen', artikel, bedeutung: 'x', beispiele: ['y'] });
const KARTEN = [karte('erziehung', 'Erziehung', 'die'), karte('ergebnis', 'Ergebnis', 'das'), karte('aerger', 'Ärger', 'der')];
const richtig = (ms = 2000) => [
  { id: 'erziehung', typ: 'artikel', gewaehlt: 'die', ms },
  { id: 'ergebnis', typ: 'artikel', gewaehlt: 'das', ms },
  { id: 'aerger', typ: 'bedeutungWort', gewaehlt: 'aerger', ms },
];

let env;
beforeEach(() => {
  Object.assign(process.env, { DATA_REPO: 'x/y', DATA_BRANCH: 'test', GITHUB_TOKEN: 't', CLASS_PIN: '1234', TEACHER_PIN: '987654' });
  _cacheLeeren();
  env = fakeUmgebung();
  env.setzen('karten.json', { version: 1, karten: KARTEN });
  env.setzen('nutzer/anna.json', { name: 'Anna', slug: 'anna', deck: ['erziehung'] });
  env.setzen('nutzer/ben.json', { name: 'Ben', slug: 'ben', deck: [] });
  env.setzen('nutzer/victor.json', { name: 'Víctor', slug: 'victor', deck: ['erziehung', 'ergebnis'] });
});

describe('POST /api/spiel', () => {
  it('rechnet die Punkte auf dem Server nach und speichert Rekorde', async () => {
    const r = await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: richtig() } });
    expect(r.status).toBe(200);
    expect(r.body.ergebnis).toMatchObject({ punkte: 150 + 150 + 160, richtig: 3, fragen: 3, zeitMs: 6000 });
    expect(r.body).toMatchObject({ neuerRekordWoche: true, neuerRekordAllzeit: true, rangWoche: 1, teilnehmerWoche: 1 });
    const s = env.holen('nutzer/anna.json').spiel;
    expect(s).toMatchObject({ woche: KW(), richtigWoche: 3, rundenWoche: 1 });
    expect(s.rekorde['alle|runde'].allzeit.punkte).toBe(460);
  });

  it('falsch gewählte Antworten geben keine Punkte, auch wenn der Client etwas anderes behauptet', async () => {
    const r = await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: [
      { id: 'erziehung', typ: 'artikel', gewaehlt: 'der', ms: 1000, richtig: true, punkte: 999 },
    ] } });
    expect(r.body.ergebnis.punkte).toBe(0);
  });

  it('bei Punktgleichstand entscheidet die (private) Zeit', async () => {
    await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'sprint', antworten: richtig(5000) } });
    await aufruf(spiel, { method: 'POST', headers: BEN, body: { deck: 'alle', modus: 'sprint', antworten: richtig(3000) } });
    const r = await aufruf(spiel, { headers: ANNA, query: { deck: 'alle', modus: 'sprint' } });
    expect(r.body.deck.woche.map((z) => z.slug)).toEqual(['ben', 'anna']);
  });

  it('ein schlechteres Spiel überschreibt den Rekord nicht, zählt aber für die Woche', async () => {
    await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: richtig() } });
    const r = await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: richtig(20000).slice(0, 1) } });
    expect(r.body.neuerRekordWoche).toBe(false);
    const s = env.holen('nutzer/anna.json').spiel;
    expect(s.rekorde['alle|runde'].woche.punkte).toBe(460);
    expect(s).toMatchObject({ richtigWoche: 4, rundenWoche: 2 });
  });

  it('Karten müssen zum gewählten Deck gehören', async () => {
    const r = await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'anna', modus: 'runde', antworten: richtig() } });
    expect(r.status).toBe(400);
    const ok = await aufruf(spiel, { method: 'POST', headers: BEN, body: { deck: 'victor', modus: 'runde', antworten: richtig().slice(0, 2) } });
    expect(ok.status).toBe(200);
  });

  it('lehnt ungültige Spiele ab', async () => {
    expect((await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'quatsch', antworten: richtig() } })).status).toBe(400);
    expect((await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: [] } })).status).toBe(400);
    const zuLang = Array.from({ length: 11 }, () => richtig()[0]);
    expect((await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: zuLang } })).status).toBe(400);
    const sprint = Array.from({ length: 40 }, () => ({ ...richtig()[0], ms: 3000 }));
    expect((await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'sprint', antworten: sprint } })).status).toBe(400);
    expect((await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'gibtsnicht', modus: 'runde', antworten: richtig() } })).status).toBe(404);
  });
});

describe('GET /api/spiel', () => {
  it('Ranglisten: Woche, Allzeit, Gesamtwertung und Klassenziel', async () => {
    await aufruf(spiel, { method: 'POST', headers: ANNA, body: { deck: 'alle', modus: 'runde', antworten: richtig() } });
    await aufruf(spiel, { method: 'POST', headers: BEN, body: { deck: 'alle', modus: 'runde', antworten: richtig(20000) } });
    await aufruf(spiel, { method: 'POST', headers: BEN, body: { deck: 'mein', modus: 'sprint', antworten: [] } }); // ungültig, zählt nicht
    // Alter Rekord aus einer früheren Woche zählt nur für «Allzeit»
    const victor = env.holen('nutzer/victor.json');
    env.setzen('nutzer/victor.json', { ...victor, spiel: { woche: '2026-W01', richtigWoche: 50, rundenWoche: 5,
      rekorde: { 'alle|runde': { woche: { punkte: 9999, zeitMs: 1, kw: '2026-W01' }, allzeit: { punkte: 9999, richtig: 10, fragen: 10, zeitMs: 1 } } } } });
    _cacheLeeren(); // direkt geschriebene Testdaten (der Server-Cache kennt sie noch nicht)

    const r = await aufruf(spiel, { headers: ANNA, query: { deck: 'alle', modus: 'runde' } });
    expect(r.body.deck.woche.map((z) => z.slug)).toEqual(['anna', 'ben']);
    expect(r.body.deck.allzeit.map((z) => z.slug)).toEqual(['victor', 'anna', 'ben']);
    expect(r.body.gesamt.map((z) => [z.slug, z.richtig])).toEqual([['anna', 3], ['ben', 3]]);
    expect(r.body.gesamtOhne.map((z) => z.slug)).toEqual(['victor']);
    expect(r.body.deck.wocheOhne.map((z) => z.slug)).toEqual(['victor']);
    expect(r.body.deck.allzeitOhne).toEqual([]);
    expect(r.body.klasse).toEqual({ richtig: 6, ziel: 1000 });
    expect(r.body.ich.rekordWoche.punkte).toBe(460);
    // Die Spielzeit der anderen bleibt privat
    for (const z of [...r.body.deck.woche, ...r.body.deck.allzeit]) expect(z).not.toHaveProperty('zeitMs');
  });

  it('alle Angemeldeten stehen in der Wochenwertung, auch ohne Spiel', async () => {
    const r = await aufruf(spiel, { headers: ANNA, query: { deck: 'alle', modus: 'sprint' } });
    expect(r.body.gesamt).toEqual([]);
    expect(r.body.gesamtOhne.map((z) => z.name)).toEqual(['Anna', 'Ben', 'Víctor']);
    expect(r.body.deck.woche).toEqual([]);
    expect(r.body.deck.wocheOhne.map((z) => z.name)).toEqual(['Anna', 'Ben', 'Víctor']);
    expect(r.body.klasse.richtig).toBe(0);
  });

  it('«Mein Deck» hat keine Deck-Rangliste', async () => {
    const r = await aufruf(spiel, { headers: ANNA, query: { deck: 'mein', modus: 'runde' } });
    expect(r.body.deck).toBeNull();
  });
});

// Gruppen (SPEC §3a). Jede Gruppe hat eigene Personen, Karten, Fortschritt und Ranglisten.
// - «klasse»: die Deutschklasse. PINs aus CLASS_PIN / TEACHER_PIN, Daten im Wurzelordner (wie bisher).
// - weitere Gruppen: in gruppen.json im Daten-Repo, PINs nur als Hash, Daten unter gruppen/<id>/.
// Abos: eine Gruppe kann das Deck einer Person aus einer anderen Gruppe abonnieren.
//   Die Karten erscheinen dort nur zum Lesen, immer aktuell (keine Kopie), mit der Id «<gruppe>~<id>».
import { createHash } from 'node:crypto';
import { lesen } from './github.js';

export const KLASSE = 'klasse';
export const ABO_TRENNER = '~';

export const pinHash = (pin) => createHash('sha256').update(`wortschatz:${String(pin).trim()}`).digest('hex');

const KLASSE_GRUPPE = Object.freeze({ id: KLASSE, name: 'Deutschklasse', ziel: 1000, abos: [] });

function sauber(g) {
  return {
    id: g.id,
    name: String(g.name || g.id),
    ziel: Number(g.ziel) > 0 ? Number(g.ziel) : 1000,
    abos: (Array.isArray(g.abos) ? g.abos : []).filter((a) => a && typeof a.gruppe === 'string' && typeof a.nutzer === 'string'),
  };
}

async function gruppenLaden() {
  const d = (await lesen('gruppen.json'))?.data;
  return Array.isArray(d?.gruppen) ? d.gruppen.filter((g) => g && /^[a-z0-9-]+$/.test(g.id) && g.id !== KLASSE) : [];
}

/** PIN → { rolle, gruppe } oder null. Die Rolle «lehrerin» bedeutet: voller Zugriff in dieser Gruppe. */
export async function anmeldungAusPin(pin) {
  const p = String(pin ?? '').trim();
  if (!p) return null;
  const gleich = (k) => process.env[k] && p === String(process.env[k]).trim();
  if (gleich('TEACHER_PIN')) return { rolle: 'lehrerin', gruppe: KLASSE_GRUPPE };
  if (gleich('CLASS_PIN')) return { rolle: 'schueler', gruppe: KLASSE_GRUPPE };
  const h = pinHash(p);
  for (const g of await gruppenLaden()) {
    if (g.leitungPinHash === h) return { rolle: 'lehrerin', gruppe: sauber(g) };
    if (g.pinHash === h) return { rolle: 'schueler', gruppe: sauber(g) };
  }
  return null;
}

/** Pfad einer Datei dieser Gruppe im Daten-Repo. */
export function datei(gruppe, name) {
  const id = typeof gruppe === 'string' ? gruppe : gruppe.id;
  return id === KLASSE ? name : `gruppen/${id}/${name}`;
}

export const istAbo = (id) => String(id).includes(ABO_TRENNER);

/** Karten aller Abos dieser Gruppe (in der Reihenfolge der abonnierten Decks). */
async function aboKarten(gruppe) {
  const listen = await Promise.all(gruppe.abos.map(async (abo) => {
    const [person, karten] = await Promise.all([
      lesen(datei(abo.gruppe, `nutzer/${abo.nutzer}.json`)),
      lesen(datei(abo.gruppe, 'karten.json')),
    ]);
    if (!person) return [];
    const nachId = new Map((karten?.data?.karten ?? []).map((k) => [k.id, k]));
    return (person.data.deck ?? []).map((id) => nachId.get(id)).filter(Boolean).map((k) => ({
      ...k,
      id: `${abo.gruppe}${ABO_TRENNER}${k.id}`,
      erstelltVon: null,
      abo: person.data.name,
      aboGruppe: abo.gruppe === KLASSE ? KLASSE_GRUPPE.name : abo.gruppe,
      _aboNutzer: abo.nutzer,
    }));
  }));
  const gesehen = new Set();
  return listen.flat().filter((k) => !gesehen.has(k.id) && gesehen.add(k.id));
}

/** { eigene, abo, alle } – eigene = karten.json dieser Gruppe (nur diese wird geschrieben). */
export async function kartenLesen(gruppe, { frisch = false } = {}) {
  const [d, abo] = await Promise.all([lesen(datei(gruppe, 'karten.json'), { frisch }), aboKarten(gruppe)]);
  const eigene = d?.data?.karten ?? [];
  return { eigene, abo, alle: [...eigene, ...abo] };
}

/**
 * Deck einer Person inkl. abonnierter Karten: Wer in dieser Gruppe denselben Namen hat wie die
 * abonnierte Person, hat deren Karten automatisch im Deck (z. B. Víctor in beiden Gruppen).
 */
export function deckMitAbos(slug, deck = [], aboListe = []) {
  const drin = new Set(deck);
  const dazu = aboListe.filter((k) => k._aboNutzer === slug && !drin.has(k.id)).map((k) => k.id);
  return dazu.length ? [...deck, ...dazu] : deck;
}

export const oeffentlich = (g) => ({ id: g.id, name: g.name });

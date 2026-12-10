// Spiel-Modus (docs/SPIEL.md): Fragen erzeugen, Antworten prüfen, Punkte berechnen. Nur reine Funktionen –
// dieselben Funktionen laufen im Browser (Spiel) und auf dem Server (Punkte nachrechnen).
import { mischen } from './srs.js';
import { lueckenTeile } from './text.js';

export const MODI = {
  runde: { name: 'Runde', fragen: 10, beschreibung: '10 Fragen – richtig und schnell' },
  sprint: { name: 'Sprint', sekunden: 60, beschreibung: '60 Sekunden – so viele wie möglich' },
};

/** Fragetypen (Gewichte: Produktion – Bedeutung/Lückensatz → Wort – kommt häufiger als Wiedererkennen). */
export const TYPEN = {
  artikel: { gewicht: 2, titel: 'der, die oder das?' },
  bedeutungWort: { gewicht: 3, titel: 'Welches Wort passt?' },
  luecke: { gewicht: 3, titel: 'Was fehlt im Satz?' },
  wortBedeutung: { gewicht: 1, titel: 'Was bedeutet das?' },
};

const SPEED_VOLL_MS = 3000;   // bis 3 s: voller Tempobonus
const SPEED_NULL_MS = 12000;  // ab 12 s: kein Tempobonus
export const SPRINT_STRAFE_MS = 2000; // falsche Antwort im Sprint kostet 2 s (gegen blindes Raten)

/** Welche Fragetypen passen zu einer Karte? */
export function moeglicheTypen(k) {
  const t = ['bedeutungWort', 'wortBedeutung'];
  if (k.wortart === 'Nomen' && k.artikel) t.push('artikel');
  if (k.luecke?.satz && k.luecke?.loesung) t.push('luecke');
  return t;
}

function gewichtetWaehlen(typen, zufall) {
  const summe = typen.reduce((s, t) => s + TYPEN[t].gewicht, 0);
  let r = zufall() * summe;
  for (const t of typen) { r -= TYPEN[t].gewicht; if (r < 0) return t; }
  return typen[typen.length - 1];
}

/**
 * Ablenker (falsche Antworten): möglichst dieselbe Wortart – «konkurrierende» Alternativen
 * lösen mehr Abruf aus als offensichtlich falsche (Little & Bjork). Zuerst aus dem Deck, dann aus allen Karten.
 * passt(k): ob die Karte für diesen Fragetyp als Ablenker taugt.
 */
function ablenker(karte, deck, alle, anzahl, zufall, passt) {
  const gesehen = new Set([karte.id]);
  const out = [];
  const stufen = [
    deck.filter((k) => k.wortart === karte.wortart),
    alle.filter((k) => k.wortart === karte.wortart),
    deck,
    alle,
  ];
  for (const stufe of stufen) {
    for (const k of mischen(stufe, zufall)) {
      if (out.length >= anzahl) return out;
      if (gesehen.has(k.id) || !passt(k)) continue;
      gesehen.add(k.id);
      out.push(k);
    }
  }
  return out;
}

/** Eine Frage zu einer Karte. Antworten sind Karten-IDs (bzw. der/die/das beim Artikel). */
export function frageErstellen(karte, deck, alle, zufall = Math.random, typ = null) {
  const typen = moeglicheTypen(karte);
  const t = typ && typen.includes(typ) ? typ : gewichtetWaehlen(typen, zufall);

  if (t === 'artikel') {
    return { id: karte.id, typ: t, wort: karte.wort, optionen: ['der', 'die', 'das'], richtig: karte.artikel };
  }

  let passt = () => true;
  if (t === 'luecke') {
    const eigene = karte.luecke.loesung.toLowerCase();
    passt = (k) => k.luecke?.loesung && k.luecke.loesung.toLowerCase() !== eigene
      && k.luecke.loesung.split(' … ').length === karte.luecke.loesung.split(' … ').length;
  }
  if (t === 'bedeutungWort' || t === 'wortBedeutung') passt = (k) => k.wort.toLowerCase() !== karte.wort.toLowerCase();

  const falsche = ablenker(karte, deck, alle, 3, zufall, passt);
  const optionen = mischen([karte.id, ...falsche.map((k) => k.id)], zufall);
  return { id: karte.id, typ: t, optionen, richtig: karte.id };
}

/**
 * Fragen für ein Spiel. Jede Karte höchstens einmal, solange es genug gibt; bei kleinen Decks
 * wird wiederholt, aber nie dieselbe Karte zweimal hintereinander.
 */
export function fragenErstellen(deck, alle, anzahl, zufall = Math.random) {
  if (!deck.length) return [];
  const fragen = [];
  let stapel = [];
  let letzte = null;
  while (fragen.length < anzahl) {
    if (!stapel.length) stapel = mischen(deck, zufall);
    let k = stapel.shift();
    if (k.id === letzte && stapel.length) { stapel.push(k); k = stapel.shift(); }
    if (k.id === letzte && deck.length > 1) continue;
    fragen.push(frageErstellen(k, deck, alle, zufall));
    letzte = k.id;
  }
  return fragen;
}

/** Ist die Antwort richtig? (Server prüft mit den echten Karten.) */
export function istRichtig(antwort, karte) {
  if (!karte) return false;
  if (antwort.typ === 'artikel') return antwort.gewaehlt === karte.artikel;
  return antwort.gewaehlt === karte.id;
}

/** Punkte für eine Antwort. serie = Anzahl richtige Antworten in Folge, inklusive dieser. */
export function punkte({ richtig, ms, serie, modus }) {
  if (!richtig) return 0;
  let p = 100;
  if (modus === 'runde') {
    const anteil = (SPEED_NULL_MS - Math.max(ms, SPEED_VOLL_MS)) / (SPEED_NULL_MS - SPEED_VOLL_MS);
    p += Math.round(50 * Math.min(1, Math.max(0, anteil)));
  }
  if (serie >= 3) p += Math.min(30, (serie - 2) * 10);
  return p;
}

/** Ganzes Spiel auswerten. antworten: [{ id, typ, gewaehlt, ms }]. karteVon(id) → Karte. */
export function auswerten(antworten, karteVon, modus) {
  let serie = 0, gesamt = 0, richtigeAnzahl = 0, zeitMs = 0;
  const einzeln = antworten.map((a) => {
    const richtig = istRichtig(a, karteVon(a.id));
    serie = richtig ? serie + 1 : 0;
    const p = punkte({ richtig, ms: a.ms, serie, modus });
    gesamt += p;
    if (richtig) richtigeAnzahl++;
    zeitMs += a.ms;
    return { ...a, richtig, punkte: p };
  });
  return { punkte: gesamt, richtig: richtigeAnzahl, fragen: antworten.length, zeitMs, einzeln };
}

/** Text zur richtigen Antwort (für die Rückmeldung). */
export function loesungsText(frage, karte) {
  if (frage.typ === 'artikel') return `${karte.artikel} ${karte.wort}`;
  if (frage.typ === 'luecke') return lueckenTeile(karte.luecke.satz, karte.luecke.loesung).map((t) => t.text ?? t.loesung).join('');
  return karte.wortart === 'Nomen' && karte.artikel ? `${karte.artikel} ${karte.wort}` : karte.wort;
}

/** Kalenderwoche nach ISO 8601 als «2026-W50» (Woche beginnt am Montag). tag: 'YYYY-MM-DD'. */
export function kalenderwoche(tag) {
  const [y, m, d] = tag.split('-').map(Number);
  const datum = new Date(Date.UTC(y, m - 1, d));
  const wochentag = datum.getUTCDay() || 7;
  datum.setUTCDate(datum.getUTCDate() + 4 - wochentag);
  const jahrStart = new Date(Date.UTC(datum.getUTCFullYear(), 0, 1));
  const woche = Math.ceil(((datum - jahrStart) / 86400000 + 1) / 7);
  return `${datum.getUTCFullYear()}-W${String(woche).padStart(2, '0')}`;
}

/** Ein Ergebnis ist besser, wenn es mehr Punkte hat; bei Gleichstand gewinnt die kürzere Zeit. */
export function besser(a, b) {
  if (!b) return true;
  if (!a) return false;
  return a.punkte > b.punkte || (a.punkte === b.punkte && a.zeitMs < b.zeitMs);
}

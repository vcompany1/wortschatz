// Wiederholung mit Abständen (vereinfachtes Anki, SPEC §4.4). Nur reine Funktionen.
//
// Zustand pro Karte: { intervall, ease, faellig, wiederholungen, letzte, erstmals, bewertung, ts }
//   intervall  Tage bis zur nächsten Wiederholung
//   ease       Faktor (Start 2.5, min 1.3, max 3.0)
//   faellig    'YYYY-MM-DD'
//   erstmals   Tag der ersten Bewertung (zählt für das Tageslimit neuer Karten)

export const START_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_EASE = 3.0;

/** Heutiges Datum in der Zeitzone des Geräts als 'YYYY-MM-DD'. */
export function heuteStr(datum = new Date()) {
  const y = datum.getFullYear();
  const m = String(datum.getMonth() + 1).padStart(2, '0');
  const d = String(datum.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function plusTage(tag, n) {
  const [y, m, d] = tag.split('-').map(Number);
  return heuteStr(new Date(y, m - 1, d + n));
}

/** Neuer Zustand nach einer Bewertung ('schwer' | 'mittel' | 'leicht'). */
export function bewerten(alt, bewertung, heute, ts = Date.now()) {
  const intervallAlt = alt?.intervall ?? 0;
  let ease = alt?.ease ?? START_EASE;
  let intervall;

  if (bewertung === 'schwer') {
    intervall = 1;
    ease = Math.max(MIN_EASE, ease - 0.2);
  } else if (bewertung === 'mittel') {
    intervall = Math.max(2, Math.round(intervallAlt * ease));
  } else if (bewertung === 'leicht') {
    intervall = Math.max(4, Math.round(intervallAlt * ease * 1.3));
    ease = Math.min(MAX_EASE, ease + 0.15);
  } else {
    throw new Error(`Unbekannte Bewertung: ${bewertung}`);
  }

  return {
    intervall,
    ease: Math.round(ease * 100) / 100,
    faellig: plusTage(heute, intervall),
    wiederholungen: (alt?.wiederholungen ?? 0) + 1,
    letzte: heute,
    erstmals: alt?.erstmals ?? heute,
    bewertung,
    ts,
  };
}

/** Text für den Knopf: wann kommt die Karte wieder? */
export function abstandText(tage) {
  if (tage <= 1) return 'morgen';
  if (tage < 30) return `in ${tage} Tagen`;
  const monate = Math.round(tage / 30);
  return monate <= 1 ? 'in 1 Monat' : `in ${monate} Monaten`;
}

/**
 * Warteschlange für heute:
 * 1. fällige Karten (faellig ≤ heute), nach faellig und dann nach ease (schwierigere zuerst)
 * 2. danach neue Karten in Deck-Reihenfolge, höchstens so viele wie heute noch erlaubt.
 */
export function warteschlange(deck, fortschritt, heute, neuProTag, extraNeu = 0) {
  const faellige = [];
  const neue = [];
  let neuHeuteGelernt = 0;

  for (const id of deck) {
    const z = fortschritt[id];
    if (!z) neue.push(id);
    else {
      if (z.erstmals === heute) neuHeuteGelernt++;
      if (z.faellig <= heute) faellige.push(id);
    }
  }

  faellige.sort((a, b) => {
    const za = fortschritt[a], zb = fortschritt[b];
    return za.faellig.localeCompare(zb.faellig) || za.ease - zb.ease;
  });

  const erlaubtNeu = Math.max(0, neuProTag - neuHeuteGelernt) + extraNeu;
  return {
    ids: [...faellige, ...neue.slice(0, erlaubtNeu)],
    faellig: faellige.length,
    neu: Math.min(neue.length, erlaubtNeu),
    neuUebrig: Math.max(0, neue.length - erlaubtNeu),
  };
}

/** Wie viele Karten später kommt eine «schwere» Karte in derselben Sitzung nochmals? */
export const SCHWER_WIEDER_NACH = 3;

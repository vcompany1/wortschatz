// Wiederholung mit Abständen (SPEC §4.4). Nur reine Funktionen.
//
// Lernpsychologische Grundlagen:
//  1. Abrufübung (testing effect): Die Vorderseite zwingt zum aktiven Erinnern, bevor man die Lösung sieht.
//  2. Verteiltes Lernen (spacing): Die Abstände wachsen, wenn man sich erinnert, und schrumpfen bei Fehlern.
//  3. «Successive relearning» (Rawson & Dunlosky): Eine Karte, die man nicht wusste, kommt in derselben
//     Sitzung wieder, bis man sie einmal richtig abrufen kann – erst dann gilt sie für heute als gelernt.
//     Neue Karten werden nach dem ersten Sehen (wenn nicht «leicht») einmal in der Sitzung nochmals geprüft.
//  4. Durchmischen (interleaving): Neue Karten werden zwischen die Wiederholungen verteilt und gemischt,
//     damit man nicht die Reihenfolge lernt und ähnliche Wörter (Sonnenaufgang/Sonnenuntergang) sich
//     nicht direkt hintereinander stören.
//  5. Leichte Streuung der Abstände (±10 %), damit gemeinsam gelernte Karten nicht für immer zusammen kommen.
//
//  6. Zwei Richtungen: Wort → Bedeutung (erkennen) und Bedeutung + Lückensatz → Wort (selbst produzieren).
//     Die schwierigere Richtung «rückwärts» kommt erst dazu, wenn man das Wort schon etwas kennt
//     (Intervall ≥ 3 Tage), und nie am selben Tag wie die andere Richtung derselben Karte –
//     sonst antwortet man aus dem Kurzzeitgedächtnis statt aus dem Langzeitgedächtnis.
//
// Fortschritt-Schlüssel: «id» = vorwärts, «id:r» = rückwärts.
// Zustand pro Schlüssel: { intervall, ease, faellig, wiederholungen, letzte, erstmals, bewertung, ts }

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

const runden2 = (x) => Math.round(x * 100) / 100;

/**
 * Neuer Zustand nach einer Bewertung ('schwer' | 'mittel' | 'leicht').
 * optionen.zufall: Zufallsfunktion (0–1) für die Streuung; 0.5 = keine Streuung.
 */
export function bewerten(alt, bewertung, heute, { ts = Date.now(), zufall = Math.random } = {}) {
  if (!['schwer', 'mittel', 'leicht'].includes(bewertung)) throw new Error(`Unbekannte Bewertung: ${bewertung}`);

  const neuOderHeute = !alt || alt.letzte === heute; // Lernphase: neue Karte oder heute schon gesehen
  const intervallAlt = alt?.intervall ?? 0;
  let ease = alt?.ease ?? START_EASE;
  let intervall;

  if (bewertung === 'schwer') {
    // Nicht gewusst: morgen wieder (und heute noch einmal, siehe nochmal()).
    intervall = 1;
    const schonHeuteBestraft = alt?.letzte === heute && alt?.bewertung === 'schwer';
    if (!schonHeuteBestraft) ease = Math.max(MIN_EASE, ease - 0.2);
  } else if (neuOderHeute) {
    // Lernphase: Abstände ab heute neu beginnen, nicht vervielfachen.
    intervall = bewertung === 'mittel' ? 1 : 3;
    if (bewertung === 'leicht') ease = Math.min(MAX_EASE, ease + 0.15);
  } else if (bewertung === 'mittel') {
    intervall = Math.max(2, Math.round(intervallAlt * ease));
    if (ease < START_EASE) ease = Math.min(START_EASE, ease + 0.05); // langsam aus der «Schwer-Falle» heraus
  } else {
    intervall = Math.max(4, Math.round(intervallAlt * ease * 1.3));
    ease = Math.min(MAX_EASE, ease + 0.15);
  }

  // ±10 % Streuung ab 3 Tagen
  if (intervall >= 3) intervall = Math.max(3, Math.round(intervall * (0.9 + 0.2 * zufall())));

  return {
    intervall,
    ease: runden2(ease),
    faellig: plusTage(heute, intervall),
    wiederholungen: (alt?.wiederholungen ?? 0) + 1,
    letzte: heute,
    erstmals: alt?.erstmals ?? heute,
    bewertung,
    ts,
  };
}

/** Abstände (in Karten) für Wiederholungen innerhalb der Sitzung. */
const ABSTAENDE = [3, 5, 8];
const MAX_IN_SITZUNG = 3;

/**
 * Kommt die Karte in dieser Sitzung nochmals? Gibt den Abstand in Karten zurück oder null.
 *  - «schwer»: ja, bis sie einmal mit mittel/leicht abgerufen wurde (höchstens 3 Mal).
 *  - «mittel» beim allerersten Sehen einer neuen Karte: ja, einmal (Abruf nach kurzer Pause).
 *  - sonst: nein.
 */
export function nochmal(alt, bewertung, schonWiederholt) {
  if (schonWiederholt >= MAX_IN_SITZUNG) return null;
  if (bewertung === 'schwer') return ABSTAENDE[schonWiederholt];
  if (bewertung === 'mittel' && !alt) return ABSTAENDE[1];
  return null;
}

/** Text für den Knopf: wann kommt die Karte wieder? */
export function abstandText(tage) {
  if (tage <= 1) return 'morgen';
  if (tage < 30) return `in ${tage} Tagen`;
  const monate = Math.round(tage / 30);
  return monate <= 1 ? 'in 1 Monat' : `in ${monate} Monaten`;
}

export const RUECK = ':r';
export const istRueck = (schluessel) => schluessel.endsWith(RUECK);
export const basisId = (schluessel) => (istRueck(schluessel) ? schluessel.slice(0, -RUECK.length) : schluessel);
const geschwister = (schluessel) => (istRueck(schluessel) ? basisId(schluessel) : schluessel + RUECK);

/** Ab welchem Intervall (Tage) der Vorwärts-Richtung die Rückwärts-Richtung dazukommt. */
export const RUECK_AB_TAGEN = 3;

/**
 * Alle Lerneinheiten eines Decks: jede Karte vorwärts, und rückwärts, sobald sie einen Lückensatz hat
 * und vorwärts schon sitzt. hatLuecke(id) → boolean.
 */
export function einheiten(deck, fortschritt, hatLuecke) {
  const out = [];
  for (const id of deck) {
    out.push(id);
    const r = id + RUECK;
    if (hatLuecke(id) && (fortschritt[r] || (fortschritt[id]?.intervall ?? 0) >= RUECK_AB_TAGEN)) out.push(r);
  }
  return out;
}

/** Fisher-Yates mit austauschbarer Zufallsfunktion (für Tests). */
export function mischen(liste, zufall = Math.random) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Warteschlange für heute:
 *  - fällige Karten (faellig ≤ heute): die am längsten überfälligen und schwierigsten zuerst,
 *  - neue Karten: die ältesten im Deck (Lektionsreihenfolge), höchstens so viele wie heute noch erlaubt,
 *    gemischt und gleichmässig zwischen die Wiederholungen verteilt.
 */
export function warteschlange(deck, fortschritt, heute, neuProTag, extraNeu = 0, zufall = Math.random) {
  const faellige = [];
  const neue = [];
  let neuHeuteGelernt = 0;

  for (const id of deck) {
    const z = fortschritt[id];
    if (z?.erstmals === heute) neuHeuteGelernt++;
    // Geschwister heute schon geübt → diese Richtung erst an einem anderen Tag.
    if (fortschritt[geschwister(id)]?.letzte === heute && z?.letzte !== heute) continue;
    if (!z) neue.push(id);
    else if (z.faellig <= heute) faellige.push(id);
  }

  faellige.sort((a, b) => {
    const za = fortschritt[a], zb = fortschritt[b];
    return za.faellig.localeCompare(zb.faellig) || za.ease - zb.ease;
  });

  // Nie beide Richtungen derselben Karte in einer Sitzung: vorwärts hat Vorrang.
  const drin = new Set();
  const ohneGeschwister = (liste) => liste.filter((id) => {
    if (drin.has(basisId(id))) return false;
    drin.add(basisId(id));
    return true;
  });
  const faelligEinzeln = ohneGeschwister([...faellige].sort((a, b) => istRueck(a) - istRueck(b)));
  faellige.splice(0, faellige.length, ...faellige.filter((id) => faelligEinzeln.includes(id)));

  const erlaubtNeu = Math.max(0, neuProTag - neuHeuteGelernt) + extraNeu;
  const neueEinzeln = ohneGeschwister(neue);
  const heuteNeu = mischen(neueEinzeln.slice(0, erlaubtNeu), zufall);

  // Neue Karten gleichmässig zwischen die fälligen verteilen.
  const ids = [];
  const schritt = heuteNeu.length ? (faellige.length + heuteNeu.length) / heuteNeu.length : Infinity;
  let f = 0, n = 0;
  for (let i = 0; i < faellige.length + heuteNeu.length; i++) {
    const neuDran = n < heuteNeu.length && (f >= faellige.length || i >= Math.round((n + 1) * schritt) - 1);
    ids.push(neuDran ? heuteNeu[n++] : faellige[f++]);
  }

  return {
    ids,
    faellig: faellige.length,
    neu: heuteNeu.length,
    neuUebrig: Math.max(0, neueEinzeln.length - erlaubtNeu),
  };
}

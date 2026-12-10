// Prüfen und Bereinigen des Karteninhalts (Vertrag: docs/SPEC.md §2.1, docs/PROMPT.md).
// Reine Funktionen – benutzt vom Server (KI-Antwort, Speichern) und vom Formular.
import { ohneEszett, schluessel } from './text.js';

export const WORTARTEN = ['Nomen', 'Verb', 'Adjektiv', 'Adverb', 'Adjektiv / Adverb', 'Partizip II', 'Präposition', 'Konnektor', 'Redewendung', 'Andere'];
export const MERKMALE = ['trennbar', 'reflexiv', 'unregelmässig'];
export const ARTIKEL = ['der', 'die', 'das'];

/** Die Inhaltsfelder einer Karte (ohne id, schluessel und Metadaten). */
export const INHALT_FELDER = ['wort', 'wortart', 'merkmale', 'artikel', 'plural', 'formen', 'rektion', 'bedeutung',
  'beispiele', 'luecke', 'aehnlich', 'gegenteil', 'wortfamilie', 'achtung'];

const text = (v, max, { eszettErlaubt = false } = {}) => {
  if (typeof v !== 'string') return '';
  const t = v.replace(/\s+/g, ' ').trim();
  return (eszettErlaubt ? t : ohneEszett(t)).slice(0, max);
};
const textOderNull = (v, max, opt) => text(v, max, opt) || null;
const liste = (v, maxAnzahl, maxLaenge) =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\s*[·,;]\s*/) : [])
    .map((x) => text(x, maxLaenge)).filter(Boolean).slice(0, maxAnzahl);

/** Anzahl Teile einer Lösung: «habt … vor» → 2 */
const loesungsTeile = (loesung) => String(loesung).split(/\s*(?:…|\.\.\.)\s*/).filter(Boolean).length;

export function lueckeBereinigen(l) {
  if (!l || typeof l !== 'object') return null;
  const satz = text(l.satz, 300).replace(/_{2,}/g, '___');
  const loesung = text(l.loesung, 80).replace(/\.\.\./g, '…');
  if (!satz || !loesung) return null;
  if (satz.split('___').length - 1 !== loesungsTeile(loesung)) return null;
  return { satz, loesung };
}

/**
 * Bereinigt einen Karteninhalt. Gibt { karte, fehler } zurück; fehler ist ein deutscher Satz oder null.
 * Nimmt nur die bekannten Felder; alles andere wird ignoriert.
 */
export function karteBereinigen(roh) {
  const r = roh && typeof roh === 'object' ? roh : {};
  const wortart = WORTARTEN.includes(r.wortart) ? r.wortart : 'Andere';
  let wort = text(r.wort, 80);
  let artikel = ARTIKEL.includes(r.artikel) ? r.artikel : null;

  // «die Erziehung» als Nomen → Artikel herausziehen (Vorderseite ohne Artikel)
  if (wortart === 'Nomen') {
    const m = wort.match(/^(der|die|das)\s+(.+)$/i);
    if (m) { artikel = artikel || m[1].toLowerCase(); wort = m[2]; }
    if (wort) wort = wort[0].toUpperCase() + wort.slice(1);
  }

  const karte = {
    wort,
    wortart,
    merkmale: liste(r.merkmale, 3, 20).filter((m) => MERKMALE.includes(m)),
    artikel: wortart === 'Nomen' ? artikel : null,
    plural: wortart === 'Nomen' ? textOderNull(r.plural, 80) : null,
    formen: textOderNull(r.formen, 120),
    rektion: textOderNull(r.rektion, 120),
    bedeutung: text(r.bedeutung, 500),
    beispiele: liste(r.beispiele, 3, 250),
    luecke: lueckeBereinigen(r.luecke),
    aehnlich: liste(r.aehnlich, 5, 80),
    gegenteil: liste(r.gegenteil, 5, 80),
    wortfamilie: liste(r.wortfamilie, 5, 120),
    // In «Achtung» darf ß stehen, um den Unterschied CH/DE zu erklären (mässig ↔ mäßig).
    achtung: textOderNull(r.achtung, 400, { eszettErlaubt: true }),
  };

  let fehler = null;
  if (!karte.wort) fehler = 'Das Wort fehlt.';
  else if (!schluessel(karte.wort)) fehler = 'Das Wort ist ungültig.';
  else if (!karte.bedeutung) fehler = 'Die Bedeutung fehlt.';
  else if (karte.beispiele.length === 0) fehler = 'Es braucht mindestens ein Beispiel.';
  else if (wortart === 'Nomen' && !karte.artikel) fehler = 'Bei Nomen braucht es einen Artikel (der, die, das).';
  else if (wortart === 'Nomen' && !karte.plural) fehler = 'Bei Nomen braucht es den Plural (oder «kein Plural»).';

  return { karte, fehler };
}

const FUELLWOERTER = new Set(['nichts', 'etwas', 'viel', 'einiges', 'sein', 'haben', 'machen', 'werden', 'einem', 'einer',
  'eine', 'durchführen', 'körperlich', 'oder', 'und']);

/**
 * Verrät die Erklärung das Wort? Vergleicht den Wortstamm jedes wichtigen Teils des Wortes
 * (ohne Artikel, sich, etw., Füllwörter) mit der Erklärung.
 */
export function verraetWort(bedeutung, wort) {
  const b = String(bedeutung).toLowerCase();
  const teile = schluessel(wort).replace(/[()/]/g, ' ').split(/\s+/)
    .filter((t) => t.length >= 4 && !FUELLWOERTER.has(t));
  return teile.some((t) => b.includes(t.slice(0, Math.max(4, t.length - 3))));
}

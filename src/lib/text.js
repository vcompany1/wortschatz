// Reine Hilfsfunktionen – werden von Frontend UND /api benutzt.

/** «Víctor Müller» → «victor-mueller». Für Dateinamen und Karten-IDs. */
export function slug(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Schlüssel für die Duplikat-Erkennung (SPEC §4.3):
 * Kleinbuchstaben → Artikel am Anfang weg → sich / etw. / jdm. / jdn. / jds. weg
 * → Satzzeichen am Ende weg → Leerzeichen zusammenfassen.
 */
export function schluessel(wort) {
  return String(wort ?? '')
    .toLowerCase()
    .trim()
    .replace(/^(der|die|das)\s+/, '')
    .replace(/(^|\s)(sich|etw\.|jdm\.|jdn\.|jds\.)(?=\s|$)/g, ' ')
    .replace(/[.,;:!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Schweizer Rechtschreibung: ß → ss (Sicherheitsnetz für KI-Texte). */
export function ohneEszett(text) {
  return typeof text === 'string' ? text.replace(/ß/g, 'ss') : text;
}

/** Erlaubte Vornamen: 1–30 Zeichen, Buchstaben, Leerzeichen, Bindestrich, Apostroph. */
export function gueltigerName(name) {
  const n = String(name ?? '').trim();
  return n.length >= 1 && n.length <= 30 && /^[\p{L}][\p{L} '\-]*$/u.test(n) && slug(n).length > 0;
}

/**
 * Lückensatz in Teile zerlegen: [{ text }, { loesung }] – zum Anzeigen mit Lücken oder gefüllt.
 * «Was ___ ihr in den Ferien ___?» + «habt … vor» → Text, «habt», Text, «vor», Text
 */
export function lueckenTeile(satz, loesung) {
  const stuecke = String(satz).split('___');
  const loesungen = String(loesung).split(/\s*…\s*/);
  const teile = [];
  stuecke.forEach((t, i) => {
    if (t) teile.push({ text: t });
    if (i < stuecke.length - 1) teile.push({ loesung: loesungen[i] ?? '' });
  });
  return teile;
}

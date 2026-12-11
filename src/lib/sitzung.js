// Anmeldungen im Browser merken (localStorage kann fehlen oder blockiert sein).
// Man kann in mehreren Gruppen angemeldet sein (z. B. Klasse + Freunde) und im Profil wechseln.
const LISTE = 'wortschatz.sitzungen';
const AKTIV = 'wortschatz.aktiv';
const ALT = 'wortschatz.sitzung'; // eine einzige Anmeldung (vor den Gruppen)

export const KLASSE = { id: 'klasse', name: 'Deutschklasse' };

/** Eindeutig pro Gruppe und Person. */
export const sitzungsSchluessel = (s) => `${s.gruppe?.id ?? KLASSE.id}:${s.slug}`;

/** Name für lokal gespeicherte Bewertungen. In der Klasse wie früher (nur der Slug), damit nichts verloren geht. */
export const speicherName = (s) => ((s.gruppe?.id ?? KLASSE.id) === KLASSE.id ? s.slug : `${s.gruppe.id}.${s.slug}`);

export const istKlasse = (s) => (s?.gruppe?.id ?? KLASSE.id) === KLASSE.id;

const gueltig = (s) => s && s.pin && s.slug;
const mitGruppe = (s) => ({ ...s, gruppe: s.gruppe?.id ? s.gruppe : KLASSE });

function lesen(k, standard) {
  try { return JSON.parse(localStorage.getItem(k) || 'null') ?? standard; } catch { return standard; }
}
function schreiben(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* egal */ }
}

export function alleSitzungen() {
  let liste = lesen(LISTE, null);
  if (!Array.isArray(liste)) {
    const alt = lesen(ALT, null);
    liste = gueltig(alt) ? [mitGruppe(alt)] : [];
    if (liste.length) { schreiben(LISTE, liste); schreiben(AKTIV, sitzungsSchluessel(liste[0])); }
    try { localStorage.removeItem(ALT); } catch { /* egal */ }
  }
  return liste.filter(gueltig).map(mitGruppe);
}

export function sitzungLaden() {
  const liste = alleSitzungen();
  const aktiv = lesen(AKTIV, null);
  return liste.find((s) => sitzungsSchluessel(s) === aktiv) ?? liste[0] ?? null;
}

/** Neue Anmeldung speichern (ersetzt dieselbe Person in derselben Gruppe) und aktiv setzen. */
export function sitzungSpeichern(s) {
  const neu = mitGruppe(s);
  const key = sitzungsSchluessel(neu);
  schreiben(LISTE, [...alleSitzungen().filter((x) => sitzungsSchluessel(x) !== key), neu]);
  schreiben(AKTIV, key);
  return neu;
}

export function sitzungWechseln(s) {
  schreiben(AKTIV, sitzungsSchluessel(s));
  return s;
}

/** Aus dieser Gruppe abmelden. Gibt die nächste gespeicherte Anmeldung zurück (oder null). */
export function sitzungLoeschen(s) {
  const rest = alleSitzungen().filter((x) => sitzungsSchluessel(x) !== sitzungsSchluessel(s));
  schreiben(LISTE, rest);
  if (rest[0]) schreiben(AKTIV, sitzungsSchluessel(rest[0]));
  else try { localStorage.removeItem(AKTIV); } catch { /* egal */ }
  return rest[0] ?? null;
}

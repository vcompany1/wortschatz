// Schnupperrunde (docs/SPIEL.md §Schnupperrunde): ein Link mit PIN und Datum führt direkt in eine
// Runde mit den Wörtern dieses Tages – ohne Anmeldung. Danach Name → Rangliste → Rundgang.
// Der PIN steht im #-Teil des Links: der wird nie an den Server geschickt und landet in keinem Log.

const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** «#runde=2525&tag=2026-12-14» → { pin, tag } oder null. */
export function einladungLesen(hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  if (!h.startsWith('runde=')) return null;
  const p = new URLSearchParams(h);
  const pin = (p.get('runde') ?? '').trim();
  if (!/^\d{4,8}$/.test(pin)) return null;
  const tag = p.get('tag');
  return { pin, tag: tag && TAG.test(tag) ? tag : null };
}

export function einladungsLink(basis, pin, tag) {
  return `${String(basis).replace(/\/+$/, '')}/#runde=${pin}${tag ? `&tag=${tag}` : ''}`;
}

/** Tage, an denen Karten dazugekommen sind, neueste zuerst: [{ tag, anzahl }]. */
export function tageMitKarten(karten, max = 5) {
  const zaehler = new Map();
  for (const k of karten ?? []) {
    if (k.abo || !TAG.test(k.erstelltAm ?? '')) continue;
    zaehler.set(k.erstelltAm, (zaehler.get(k.erstelltAm) ?? 0) + 1);
  }
  return [...zaehler].sort((a, b) => b[0].localeCompare(a[0])).slice(0, max).map(([tag, anzahl]) => ({ tag, anzahl }));
}

/** Karten des Tages; gibt es dort keine (falsches Datum), die des neuesten Tages. */
export function kartenVomTag(karten, tag) {
  const vom = (t) => (karten ?? []).filter((k) => !k.abo && k.erstelltAm === t);
  const genau = tag ? vom(tag) : [];
  if (genau.length) return { tag, karten: genau };
  const neuester = tageMitKarten(karten, 1)[0]?.tag ?? null;
  return { tag: neuester, karten: neuester ? vom(neuester) : [] };
}

/** «2026-12-14» → «14.12.» */
export function tagKurz(tag) {
  if (!tag || !TAG.test(tag)) return '';
  const [, m, d] = tag.split('-');
  return `${Number(d)}.${Number(m)}.`;
}

// POST /api/login { pin, name, bestaetigt? } → { rolle, slug, name, existiert, gruppe: { id, name } }
// Der PIN bestimmt die Gruppe; Namen sind nur innerhalb einer Gruppe eindeutig.
import { anmeldungAusPin, falscherPin, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren } from './_lib/github.js';
import { datei, oeffentlich } from './_lib/gruppen.js';
import { slug, gueltigerName } from '../src/lib/text.js';

export default sicher(async (req, res) => {
  if (req.method !== 'POST') return fehler(res, 405, 'Nur POST erlaubt.');
  const { pin, name, bestaetigt } = req.body ?? {};

  const a = await anmeldungAusPin(pin);
  if (!a) return falscherPin(res);
  const { rolle } = a;
  const gruppe = oeffentlich(a.gruppe);
  if (!gueltigerName(name)) return fehler(res, 400, 'Bitte gib deinen Vornamen ein (nur Buchstaben).');

  const sauberName = String(name).trim().replace(/\s+/g, ' ');
  const s = slug(sauberName);
  const pfad = datei(a.gruppe, `nutzer/${s}.json`);

  const vorhanden = await lesen(pfad, { frisch: true });
  if (vorhanden) {
    // Name gibt es schon: erst nachfragen «Bist du das?»
    return res.status(200).json({ existiert: true, bestaetigt: Boolean(bestaetigt), name: vorhanden.data.name, slug: s, rolle, gruppe });
  }

  const heute = new Date().toISOString().slice(0, 10);
  const neu = await aktualisieren(pfad, (data) => data ?? {
    name: sauberName,
    slug: s,
    erstelltAm: heute,
    deck: [],
    fortschritt: {},
    nutzung: { datum: null, anzahl: 0 },
  }, `Neue Person: ${sauberName} (${gruppe.id})`);

  return res.status(200).json({ existiert: false, bestaetigt: true, name: neu.name, slug: s, rolle, gruppe });
});

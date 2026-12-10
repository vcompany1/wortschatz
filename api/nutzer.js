// /api/nutzer (SPEC §5)
//   GET                 → { nutzer: [{ name, slug, anzahl }] }
//   GET ?slug=…         → Deck dieser Person (Fortschritt nur für die eigene Person)
//   POST { aktion, id } → eigenes Deck ändern ('hinzufuegen' | 'entfernen')
import { anmeldung, fehler, sicher } from './_lib/auth.js';
import { lesen, aktualisieren, auflisten } from './_lib/github.js';
import { slug as zuSlug } from '../src/lib/text.js';
import { restHeute } from './_lib/heute.js';

export default sicher(async (req, res) => {
  const wer = await anmeldung(req, res);
  if (!wer) return;
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.method === 'GET') {
    const gefragt = req.query?.slug ? zuSlug(req.query.slug) : null;

    if (!gefragt) {
      const namen = (await auflisten('nutzer')).filter((n) => n.endsWith('.json'));
      const alle = await Promise.all(namen.map((n) => lesen(`nutzer/${n}`)));
      const nutzer = alle
        .filter(Boolean)
        .map(({ data }) => ({ name: data.name, slug: data.slug, anzahl: data.deck?.length ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
      return res.status(200).json({ nutzer });
    }

    const datei = await lesen(`nutzer/${gefragt}.json`, { frisch: gefragt === wer.slug });
    if (!datei) return fehler(res, 404, 'Diese Person gibt es nicht.');
    const { name, slug, deck = [] } = datei.data;
    if (gefragt !== wer.slug) return res.status(200).json({ name, slug, deck });

    return res.status(200).json({
      name, slug, deck,
      fortschritt: datei.data.fortschritt ?? {},
      einstellungen: {
        neuProTag: Number(process.env.NEW_CARDS_PER_DAY) || 10,
        kartenProTag: wer.rolle === 'lehrerin' ? null : Number(process.env.DAILY_CARD_LIMIT) || 20,
      },
      restHeute: restHeute(datei.data, wer.rolle),
    });
  }

  if (req.method === 'POST') {
    const { aktion, id } = req.body ?? {};
    if (!['hinzufuegen', 'entfernen'].includes(aktion) || typeof id !== 'string') {
      return fehler(res, 400, 'Ungültige Anfrage.');
    }
    if (aktion === 'hinzufuegen') {
      const karten = await lesen('karten.json');
      if (!karten?.data?.karten?.some((k) => k.id === id)) return fehler(res, 404, 'Diese Karte gibt es nicht mehr.');
    }
    let fehlt = false;
    const neu = await aktualisieren(`nutzer/${wer.slug}.json`, (data) => {
      if (!data) { fehlt = true; return undefined; }
      const deck = data.deck ?? [];
      const drin = deck.includes(id);
      if (aktion === 'hinzufuegen' && drin) return undefined;
      if (aktion === 'entfernen' && !drin) return undefined;
      data.deck = aktion === 'hinzufuegen' ? [...deck, id] : deck.filter((x) => x !== id);
      return data;
    }, `Deck ${wer.slug}: ${aktion === 'hinzufuegen' ? '+' : '−'} ${id}`);
    if (fehlt) return fehler(res, 401, 'Bitte melde dich neu an.');
    return res.status(200).json({ deck: neu.deck });
  }

  return fehler(res, 405, 'Methode nicht erlaubt.');
});

// Für neue Personen mit leerem Deck: mit einem Tipp Karten übernehmen und sofort loslegen.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useDaten } from '../daten.jsx';

export default function DeckStart({ onFertig, onTab, leer = true }) {
  const { karten, ich, sitzung, deckUebernehmen, gruppenWort } = useDaten();
  const [personen, setPersonen] = useState(null);
  const [laeuft, setLaeuft] = useState(null); // was gerade übernommen wird
  const [fehler, setFehler] = useState('');

  useEffect(() => {
    api.nutzerListe()
      .then((r) => setPersonen(r.nutzer.filter((p) => p.slug !== sitzung.slug && p.anzahl > 0)))
      .catch(() => setPersonen([]));
  }, [sitzung.slug]);

  async function uebernehmen(welche, holeIds) {
    setFehler('');
    setLaeuft(welche);
    try {
      const ids = await holeIds();
      await deckUebernehmen(ids);
      onFertig();
    } catch (e) {
      setFehler(e.message);
      setLaeuft(null);
    }
  }

  const meins = new Set(ich?.deck ?? []);
  const alle = (karten ?? []).filter((k) => !meins.has(k.id)).length;

  return (
    <div className="deck-start">
      {leer ? <p className="leer-gross">Dein Deck ist noch leer</p> : <p className="leer-gross">Mehr Karten üben</p>}
      <p>{leer ? 'Womit möchtest du üben?' : 'Übernimm Karten, die noch nicht in deinem Deck sind.'} Du bekommst jeden Tag höchstens 10 neue Karten – auch wenn du viele übernimmst.</p>

      {alle > 0 && (
        <button className="knopf haupt gross voll" disabled={Boolean(laeuft)}
          onClick={() => uebernehmen('alle', async () => karten.map((k) => k.id))}>
          {laeuft === 'alle' ? 'Einen Moment …' : leer ? `Alle Karten der ${gruppenWort} übernehmen (${alle})` : `Alle fehlenden Karten der ${gruppenWort} (${alle})`}
        </button>
      )}

      {personen?.length > 0 && (
        <>
          <p className="deck-start-oder">oder das Deck von jemandem übernehmen:</p>
          <ul className="personen-liste">
            {personen.map((p) => (
              <li key={p.slug}>
                <button disabled={Boolean(laeuft)}
                  onClick={() => uebernehmen(p.slug, async () => (await api.nutzer(p.slug)).deck)}>
                  <span className="liste-wort">{p.name}</span>
                  <span className="liste-wortart">{laeuft === p.slug ? 'Einen Moment …' : `${p.anzahl} Karten`}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <button className="knopf gross voll" disabled={Boolean(laeuft)} onClick={() => onTab('karten')}>Selbst Karten auswählen</button>
      {!leer && alle === 0 && <p className="hinweis">Du hast schon alle Karten der {gruppenWort} in deinem Deck.</p>}
      {fehler && <p className="fehler">{fehler}</p>}
    </div>
  );
}

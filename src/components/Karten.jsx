import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { schluessel } from '../lib/text.js';
import Rueckseite from './Rueckseite.jsx';

// Sortieren nach dem Wort ohne Klammern und Satzzeichen, z. B. «jdm. (körperlich) einiges …» unter «e».
const sortKey = (k) => k.schluessel.replace(/\([^)]*\)/g, '').replace(/[^\p{L}\s]/gu, '').trim();
const sortieren = (a, b) => sortKey(a).localeCompare(sortKey(b), 'de');

export default function Karten() {
  const [karten, setKarten] = useState(null);
  const [fehler, setFehler] = useState('');
  const [suche, setSuche] = useState('');
  const [offen, setOffen] = useState(null);

  async function laden() {
    setFehler('');
    try {
      const { karten } = await api.karten();
      setKarten([...karten].sort(sortieren));
    } catch (e) {
      setFehler(e.message);
    }
  }

  useEffect(() => { laden(); }, []);

  const gefiltert = useMemo(() => {
    if (!karten) return [];
    const s = schluessel(suche);
    if (!s) return karten;
    return karten.filter((k) => k.schluessel.includes(s) || k.wort.toLowerCase().includes(suche.trim().toLowerCase()));
  }, [karten, suche]);

  if (offen) {
    return (
      <section className="seite">
        <button className="zurueck" onClick={() => setOffen(null)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Alle Karten
        </button>
        <Rueckseite karte={offen} />
      </section>
    );
  }

  return (
    <section className="seite">
      <h1 className="seiten-titel">Karten</h1>

      <div className="suche">
        <input
          type="search"
          placeholder="Wort suchen …"
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          aria-label="Wort suchen"
        />
      </div>

      {fehler && (
        <div className="leer">
          <p className="fehler">{fehler}</p>
          <button className="knopf haupt" onClick={laden}>Nochmals versuchen</button>
        </div>
      )}

      {!karten && !fehler && <p className="hinweis">Karten werden geladen …</p>}

      {karten && (
        <>
          <p className="hinweis">
            {gefiltert.length === karten.length ? `${karten.length} Karten` : `${gefiltert.length} von ${karten.length} Karten`}
          </p>
          <ul className="kartenliste">
            {gefiltert.map((k) => (
              <li key={k.id}>
                <button onClick={() => setOffen(k)}>
                  <span className="liste-wort">{k.wort}</span>
                  <span className="liste-wortart">{k.wortart}</span>
                </button>
              </li>
            ))}
          </ul>
          {gefiltert.length === 0 && <p className="leer">Keine Karte gefunden.</p>}
        </>
      )}
    </section>
  );
}

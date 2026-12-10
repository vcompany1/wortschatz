import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useDaten } from '../daten.jsx';
import { schluessel } from '../lib/text.js';
import Rueckseite from './Rueckseite.jsx';

// Sortieren nach dem Wort ohne Klammern und Satzzeichen, z. B. «jdm. (körperlich) einiges …» unter «e».
const sortKey = (k) => k.schluessel.replace(/\([^)]*\)/g, '').replace(/[^\p{L}\s]/gu, '').trim();
const sortieren = (a, b) => sortKey(a).localeCompare(sortKey(b), 'de');

export default function Karten() {
  const { karten, ich, fehler, laden, deckAendern, sitzung } = useDaten();
  const [ansicht, setAnsicht] = useState('alle'); // 'alle' | 'mein' | slug einer anderen Person
  const [personen, setPersonen] = useState([]);
  const [fremdesDeck, setFremdesDeck] = useState(null);
  const [suche, setSuche] = useState('');
  const [offenId, setOffenId] = useState(null);
  const [meldung, setMeldung] = useState('');

  useEffect(() => {
    api.nutzerListe().then((r) => setPersonen(r.nutzer)).catch(() => {});
  }, []);

  useEffect(() => {
    setFremdesDeck(null);
    if (ansicht === 'alle' || ansicht === 'mein') return;
    api.nutzer(ansicht).then((r) => setFremdesDeck(r.deck)).catch((e) => setMeldung(e.message));
  }, [ansicht]);

  const meinDeck = useMemo(() => new Set(ich?.deck ?? []), [ich?.deck]);

  const sichtbar = useMemo(() => {
    if (!karten) return null;
    let liste = karten;
    if (ansicht === 'mein') liste = karten.filter((k) => meinDeck.has(k.id));
    else if (ansicht !== 'alle') {
      if (!fremdesDeck) return null;
      const s = new Set(fremdesDeck);
      liste = karten.filter((k) => s.has(k.id));
    }
    const q = schluessel(suche);
    if (q) liste = liste.filter((k) => k.schluessel.includes(q) || k.wort.toLowerCase().includes(suche.trim().toLowerCase()));
    return [...liste].sort(sortieren);
  }, [karten, ansicht, fremdesDeck, meinDeck, suche]);

  async function umschalten(id) {
    setMeldung('');
    try {
      await deckAendern(meinDeck.has(id) ? 'entfernen' : 'hinzufuegen', id);
    } catch (e) {
      setMeldung(e.message);
    }
  }

  const offen = offenId && karten?.find((k) => k.id === offenId);
  if (offen) {
    const drin = meinDeck.has(offen.id);
    return (
      <section className="seite">
        <button className="zurueck" onClick={() => { setOffenId(null); setMeldung(''); }}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Zurück
        </button>
        <Rueckseite karte={offen} />
        <button className={`knopf gross voll ${drin ? '' : 'haupt'}`} onClick={() => umschalten(offen.id)}>
          {drin ? 'Aus meinem Deck entfernen' : 'Zu meinem Deck hinzufügen'}
        </button>
        {meldung && <p className="fehler">{meldung}</p>}
      </section>
    );
  }

  const andere = personen.filter((p) => p.slug !== sitzung.slug);
  const titel = ansicht === 'alle' ? 'Alle Karten' : ansicht === 'mein' ? 'Mein Deck'
    : `Deck von ${personen.find((p) => p.slug === ansicht)?.name ?? '…'}`;

  return (
    <section className="seite">
      <h1 className="seiten-titel">Karten</h1>

      <label className="auswahl">
        <span className="sr-only">Welche Karten?</span>
        <select value={ansicht} onChange={(e) => { setAnsicht(e.target.value); setSuche(''); }}>
          <option value="alle">Alle Karten{karten ? ` (${karten.length})` : ''}</option>
          <option value="mein">Mein Deck{ich ? ` (${ich.deck.length})` : ''}</option>
          {andere.length > 0 && (
            <optgroup label="Deck von …">
              {andere.map((p) => <option key={p.slug} value={p.slug}>Deck von {p.name} ({p.anzahl})</option>)}
            </optgroup>
          )}
        </select>
      </label>

      <div className="suche">
        <input type="search" placeholder="Wort suchen …" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Wort suchen" />
      </div>

      {fehler && (
        <div className="leer">
          <p className="fehler">{fehler}</p>
          <button className="knopf haupt" onClick={laden}>Nochmals versuchen</button>
        </div>
      )}
      {meldung && <p className="fehler">{meldung}</p>}
      {!sichtbar && !fehler && <p className="hinweis">Karten werden geladen …</p>}

      {sichtbar && (
        <>
          <p className="hinweis">{titel} · {sichtbar.length} {sichtbar.length === 1 ? 'Karte' : 'Karten'}</p>
          {sichtbar.length > 0 ? (
            <ul className="kartenliste">
              {sichtbar.map((k) => (
                <li key={k.id}>
                  <button onClick={() => setOffenId(k.id)}>
                    <span className="liste-wort">{k.wort}</span>
                    <span className="liste-rechts">
                      <span className="liste-wortart">{k.wortart}</span>
                      <span className={`im-deck ${meinDeck.has(k.id) ? 'ja' : ''}`} aria-label={meinDeck.has(k.id) ? 'In meinem Deck' : undefined}>
                        {meinDeck.has(k.id) ? '✓' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="leer">
              {suche ? 'Keine Karte gefunden.' : ansicht === 'mein' ? 'Dein Deck ist noch leer. Öffne eine Karte und tippe auf «Zu meinem Deck hinzufügen».' : 'Dieses Deck ist noch leer.'}
            </p>
          )}
        </>
      )}
    </section>
  );
}

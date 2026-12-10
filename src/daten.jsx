// Gemeinsame Daten für alle Tabs: alle Karten + meine Nutzerdatei (Deck, Fortschritt).
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';
import { ausstehendLaden, zusammenfuehren, senden } from './lib/sync.js';

const DatenKontext = createContext(null);
export const useDaten = () => useContext(DatenKontext);

export function DatenProvider({ sitzung, children }) {
  const [karten, setKarten] = useState(null);
  const [ich, setIch] = useState(null); // { name, slug, deck, fortschritt, einstellungen }
  const [fehler, setFehler] = useState('');

  const laden = useCallback(async () => {
    setFehler('');
    try {
      await senden(sitzung.slug); // erst ausstehende Bewertungen hochladen
      const [k, n] = await Promise.all([api.karten(), api.nutzer(sitzung.slug)]);
      setKarten(k.karten);
      setIch({ ...n, fortschritt: zusammenfuehren(n.fortschritt, ausstehendLaden(sitzung.slug)) });
    } catch (e) {
      setFehler(e.message);
    }
  }, [sitzung.slug]);

  useEffect(() => { laden(); }, [laden]);

  // Beim Verlassen der App (Tab wechseln, Bildschirm aus) ausstehende Bewertungen schicken.
  useEffect(() => {
    const weg = () => { if (document.visibilityState === 'hidden') senden(sitzung.slug, { keepalive: true }); };
    document.addEventListener('visibilitychange', weg);
    return () => document.removeEventListener('visibilitychange', weg);
  }, [sitzung.slug]);

  /** Karte zum eigenen Deck hinzufügen / entfernen (sofort anzeigen, dann speichern). */
  const deckAendern = useCallback(async (aktion, id) => {
    const vorher = ich?.deck ?? [];
    const optimistisch = aktion === 'hinzufuegen' ? (vorher.includes(id) ? vorher : [...vorher, id]) : vorher.filter((x) => x !== id);
    setIch((i) => ({ ...i, deck: optimistisch }));
    try {
      const { deck } = await api.deck(aktion, id);
      setIch((i) => ({ ...i, deck }));
    } catch (e) {
      setIch((i) => ({ ...i, deck: vorher }));
      throw e;
    }
  }, [ich?.deck]);

  /** Lokalen Fortschritt nach einer Bewertung aktualisieren. */
  const fortschrittSetzen = useCallback((id, zustand) => {
    setIch((i) => ({ ...i, fortschritt: { ...i.fortschritt, [id]: zustand } }));
  }, []);

  return (
    <DatenKontext.Provider value={{ sitzung, karten, ich, fehler, laden, deckAendern, fortschrittSetzen }}>
      {children}
    </DatenKontext.Provider>
  );
}

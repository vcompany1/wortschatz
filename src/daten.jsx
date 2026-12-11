// Gemeinsame Daten für alle Tabs: alle Karten + meine Nutzerdatei (Deck, Fortschritt).
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';
import { ausstehendLaden, zusammenfuehren, senden } from './lib/sync.js';
import { speicherName, istKlasse } from './lib/sitzung.js';

const DatenKontext = createContext(null);
export const useDaten = () => useContext(DatenKontext);

export function DatenProvider({ sitzung, children }) {
  const [karten, setKarten] = useState(null);
  const [ich, setIch] = useState(null); // { name, slug, deck, fortschritt, einstellungen }
  const [fehler, setFehler] = useState('');
  const speicher = speicherName(sitzung); // Name der lokalen Warteschlange (pro Gruppe und Person)
  const gruppenWort = istKlasse(sitzung) ? 'Klasse' : 'Gruppe';

  const laden = useCallback(async () => {
    setFehler('');
    try {
      await senden(speicher); // erst ausstehende Bewertungen hochladen
      const [k, n] = await Promise.all([api.karten(), api.nutzer(sitzung.slug)]);
      setKarten(k.karten);
      setIch({ ...n, fortschritt: zusammenfuehren(n.fortschritt, ausstehendLaden(speicher)) });
    } catch (e) {
      setFehler(e.message);
    }
  }, [sitzung.slug, speicher]);

  useEffect(() => { laden(); }, [laden]);

  // Beim Verlassen der App (Tab wechseln, Bildschirm aus) ausstehende Bewertungen schicken.
  useEffect(() => {
    const weg = () => { if (document.visibilityState === 'hidden') senden(speicher, { keepalive: true }); };
    document.addEventListener('visibilitychange', weg);
    return () => document.removeEventListener('visibilitychange', weg);
  }, [speicher]);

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

  /** Mehrere Karten auf einmal ins eigene Deck (z. B. ein ganzes Deck übernehmen). */
  const deckUebernehmen = useCallback(async (ids) => {
    const r = await api.deckMehrere(ids);
    setIch((i) => ({ ...i, deck: r.deck }));
    return r.hinzugefuegt;
  }, []);

  /** Neue Karte lokal ergänzen (und ins eigene Deck, wie auf dem Server). */
  const karteHinzu = useCallback((k) => {
    setKarten((alle) => [...(alle ?? []).filter((x) => x.id !== k.id), k]);
    setIch((i) => (i.deck.includes(k.id) ? i : { ...i, deck: [...i.deck, k.id] }));
  }, []);

  const karteErsetzen = useCallback((k) => {
    setKarten((alle) => (alle ?? []).map((x) => (x.id === k.id ? k : x)));
  }, []);

  /** Nach dem Löschen: ganz weg oder nur aus meinem Deck. */
  const karteWeg = useCallback((id, { geloescht }) => {
    if (geloescht) setKarten((alle) => (alle ?? []).filter((x) => x.id !== id));
    setIch((i) => ({ ...i, deck: i.deck.filter((x) => x !== id) }));
  }, []);

  const restSetzen = useCallback((rest) => setIch((i) => ({ ...i, restHeute: rest })), []);

  /** Lokalen Fortschritt nach einer Bewertung aktualisieren. */
  const fortschrittSetzen = useCallback((id, zustand) => {
    setIch((i) => ({ ...i, fortschritt: { ...i.fortschritt, [id]: zustand } }));
  }, []);

  return (
    <DatenKontext.Provider value={{ sitzung, speicher, gruppenWort, karten, ich, fehler, laden, deckAendern, deckUebernehmen, fortschrittSetzen, karteHinzu, karteErsetzen, karteWeg, restSetzen }}>
      {children}
    </DatenKontext.Provider>
  );
}

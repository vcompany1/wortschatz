import { useState } from 'react';
import { api } from '../api.js';
import { useDaten } from '../daten.jsx';
import { alleSitzungen } from '../lib/sitzung.js';
import { karteBereinigen } from '../lib/karte.js';
import KarteFormular, { zuFormular, ausFormular } from './KarteFormular.jsx';
import Rueckseite from './Rueckseite.jsx';

export default function NeueKarte({ onTab }) {
  const { ich, karteHinzu, deckAendern, restSetzen, sitzung } = useDaten();
  // Wer in mehreren Gruppen ist, sieht deutlich, in welche Gruppe die neue Karte kommt.
  const gruppenHinweis = alleSitzungen().length > 1 && (
    <p className="gruppen-hinweis">Neue Karte für: <strong>{sitzung.gruppe?.name ?? 'Deutschklasse'}</strong> · wechseln im Profil</p>
  );
  const [eingabe, setEingabe] = useState('');
  const [zustand, setZustand] = useState('eingabe'); // eingabe | laedt | entwurf | duplikat | gespeichert
  const [formular, setFormular] = useState(null);
  const [hinweis, setHinweis] = useState(null);
  const [duplikat, setDuplikat] = useState(null); // { karte, imDeck }
  const [gespeichert, setGespeichert] = useState(null);
  const [fehler, setFehler] = useState('');
  const [speichert, setSpeichert] = useState(false);

  const rest = ich?.restHeute;

  async function erstellen(neu = false) {
    setFehler('');
    setZustand('laedt');
    try {
      const r = await api.generieren(eingabe.trim(), neu);
      if ('restHeute' in r) restSetzen(r.restHeute);
      if (r.duplikat) {
        setDuplikat({ karte: r.duplikat, imDeck: r.imDeck });
        setZustand('duplikat');
      } else {
        setFormular(zuFormular(r.entwurf));
        setHinweis(r.hinweis);
        setZustand('entwurf');
        window.scrollTo(0, 0);
      }
    } catch (e) {
      setFehler(e.message);
      setZustand(formular && neu ? 'entwurf' : 'eingabe');
    }
  }

  async function speichern() {
    const { karte, fehler: f } = karteBereinigen(ausFormular(formular));
    if (f) { setFehler(f); return; }
    setFehler('');
    setSpeichert(true);
    try {
      const r = await api.karteSpeichern(karte);
      karteHinzu(r.karte);
      setGespeichert(r.karte);
      setZustand('gespeichert');
      window.scrollTo(0, 0);
    } catch (e) {
      if (e.status === 409 && e.daten?.duplikat) {
        setDuplikat({ karte: e.daten.duplikat, imDeck: ich.deck.includes(e.daten.duplikat.id) });
        setZustand('duplikat');
      } else {
        setFehler(e.message);
      }
    } finally {
      setSpeichert(false);
    }
  }

  function neuAnfangen() {
    setEingabe('');
    setFormular(null);
    setHinweis(null);
    setDuplikat(null);
    setGespeichert(null);
    setFehler('');
    setZustand('eingabe');
    window.scrollTo(0, 0);
  }

  async function duplikatHinzufuegen() {
    try {
      await deckAendern('hinzufuegen', duplikat.karte.id);
      setDuplikat((d) => ({ ...d, imDeck: true }));
    } catch (e) {
      setFehler(e.message);
    }
  }

  // ---------- Eingabe ----------
  if (zustand === 'eingabe' || zustand === 'laedt') {
    const laedt = zustand === 'laedt';
    return (
      <section className="seite">
        <h1 className="seiten-titel">Neue Karte</h1>
        {gruppenHinweis}
        <form className="neu-form" onSubmit={(e) => { e.preventDefault(); if (eingabe.trim()) erstellen(false); }}>
          <label className="feld">
            <span className="feld-label">Wort, Ausdruck oder Verb</span>
            <input type="text" value={eingabe} onChange={(e) => setEingabe(e.target.value)} placeholder="z. B. sich verabreden"
              autoCapitalize="none" autoCorrect="off" spellCheck="false" maxLength={80} disabled={laedt} />
          </label>
          <button className="knopf haupt gross voll" type="submit" disabled={laedt || !eingabe.trim() || rest === 0}>
            {laedt ? 'Die KI schreibt die Rückseite …' : 'Rückseite erstellen'}
          </button>
          {laedt && <div className="laedt-balken" aria-hidden="true"><span /></div>}
          {rest != null && (
            <p className="hinweis">{rest === 0 ? 'Für heute hast du alle Karten erstellt. Morgen geht’s weiter!' : `Heute noch ${rest} ${rest === 1 ? 'Karte' : 'Karten'}.`}</p>
          )}
          {fehler && <p className="fehler" role="alert">{fehler}</p>}
        </form>
        <p className="hinweis klein">Gibt es die Karte schon, zeigen wir dir die vorhandene – dann kannst du sie einfach zu deinem Deck hinzufügen.</p>
      </section>
    );
  }

  // ---------- Duplikat ----------
  if (zustand === 'duplikat') {
    return (
      <section className="seite">
        <h1 className="seiten-titel">Neue Karte</h1>
        {gruppenHinweis}
        <div className="info-box">Diese Karte gibt es schon.</div>
        <Rueckseite karte={duplikat.karte} />
        {duplikat.imDeck
          ? <p className="erfolg">✓ Ist in deinem Deck</p>
          : <button className="knopf haupt gross voll" onClick={duplikatHinzufuegen}>Zu meinem Deck hinzufügen</button>}
        <button className="knopf gross voll" onClick={neuAnfangen}>Anderes Wort</button>
        {fehler && <p className="fehler">{fehler}</p>}
      </section>
    );
  }

  // ---------- Gespeichert ----------
  if (zustand === 'gespeichert') {
    return (
      <section className="seite">
        <h1 className="seiten-titel">Neue Karte</h1>
        {gruppenHinweis}
        <p className="erfolg">✓ Gespeichert und in deinem Deck</p>
        <Rueckseite karte={gespeichert} />
        <button className="knopf haupt gross voll" onClick={neuAnfangen}>Noch eine Karte</button>
        <button className="knopf gross voll" onClick={() => onTab('lernen')}>Zum Lernen</button>
      </section>
    );
  }

  // ---------- Entwurf prüfen ----------
  return (
    <section className="seite">
      <h1 className="seiten-titel">Entwurf prüfen</h1>
        {gruppenHinweis}
      <p className="hinweis">Die KI kann sich irren. Lies alles kurz durch und korrigiere, was nicht stimmt.</p>
      {hinweis && <div className="achtung"><h3>Hinweis</h3><p>{hinweis}</p></div>}
      <KarteFormular wert={formular} onChange={setFormular} />
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
      <div className="knopf-leiste">
        <button className="knopf haupt gross voll" onClick={speichern} disabled={speichert}>{speichert ? 'Wird gespeichert …' : 'Speichern'}</button>
        <div className="knopf-paar">
          <button className="knopf gross" onClick={() => erstellen(true)} disabled={speichert || rest === 0}>Neu generieren</button>
          <button className="knopf gross" onClick={neuAnfangen} disabled={speichert}>Verwerfen</button>
        </div>
        {rest != null && <p className="hinweis">«Neu generieren» zählt als neue Karte (heute noch {rest}).</p>}
      </div>
    </section>
  );
}

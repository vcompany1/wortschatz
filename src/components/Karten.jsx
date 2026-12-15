import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useDaten } from '../daten.jsx';
import { schluessel } from '../lib/text.js';
import Rueckseite from './Rueckseite.jsx';
import Modal from './Modal.jsx';
import KarteFormular, { zuFormular, ausFormular } from './KarteFormular.jsx';
import { karteBereinigen } from '../lib/karte.js';

// Sortieren nach dem Wort ohne Klammern und Satzzeichen, z. B. «jdm. (körperlich) einiges …» unter «e».
const sortKey = (k) => k.schluessel.replace(/\([^)]*\)/g, '').replace(/[^\p{L}\s]/gu, '').trim();
const sortieren = (a, b) => sortKey(a).localeCompare(sortKey(b), 'de');

const datumKurz = (t) => { const [, m, d] = t.split('-'); return `${Number(d)}.${Number(m)}.`; };

// Reihenfolge merken (pro Gerät): 'az' | 'neu'
const ORDNUNG = 'wortschatz.kartenordnung';
const ordnungLesen = () => { try { return localStorage.getItem(ORDNUNG) === 'neu' ? 'neu' : 'az'; } catch { return 'az'; } };

export default function Karten() {
  const { karten, ich, fehler, laden, deckAendern, deckUebernehmen, sitzung, karteErsetzen, karteWeg } = useDaten();
  const [bearbeiten, setBearbeiten] = useState(null); // Formularzustand
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [ansicht, setAnsicht] = useState('alle'); // 'alle' | 'mein' | slug einer anderen Person
  const [personen, setPersonen] = useState([]);
  const [fremdesDeck, setFremdesDeck] = useState(null);
  const [suche, setSuche] = useState('');
  const [offenId, setOffenId] = useState(null);
  const [meldung, setMeldung] = useState('');
  const [ordnung, setOrdnung] = useState(ordnungLesen);

  function ordnungSetzen(o) {
    setOrdnung(o);
    try { localStorage.setItem(ORDNUNG, o); } catch { /* egal */ }
  }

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
    if (ordnung === 'az') return [...liste].sort(sortieren);
    // Neueste zuerst: in einem Deck nach dem Zeitpunkt, an dem die Karte ins Deck kam (Reihenfolge des Decks);
    // bei allen Karten nach dem Erstellungstag, am selben Tag die zuletzt erstellte zuerst.
    if (ansicht === 'alle') {
      const index = new Map(karten.map((k, i) => [k.id, i]));
      return [...liste].sort((a, b) => (b.erstelltAm ?? '').localeCompare(a.erstelltAm ?? '') || index.get(b.id) - index.get(a.id));
    }
    const deck = ansicht === 'mein' ? ich.deck : fremdesDeck;
    const pos = new Map(deck.map((id, i) => [id, i]));
    return [...liste].sort((a, b) => (pos.get(b.id) ?? -1) - (pos.get(a.id) ?? -1));
  }, [karten, ansicht, fremdesDeck, meinDeck, suche, ordnung, ich?.deck]);

  // Karten dieser Ansicht, die noch nicht in meinem Deck sind (in der Reihenfolge des Decks / der Klasse).
  const fehlende = useMemo(() => {
    if (!karten || ansicht === 'mein') return [];
    const existiert = new Set(karten.map((k) => k.id));
    const quelle = ansicht === 'alle' ? karten.map((k) => k.id) : (fremdesDeck ?? []).filter((id) => existiert.has(id));
    return quelle.filter((id) => !meinDeck.has(id));
  }, [karten, ansicht, fremdesDeck, meinDeck]);

  async function alleHinzufuegen() {
    setMeldung('');
    setBeschaeftigt(true);
    try {
      const n = await deckUebernehmen(fehlende);
      setMeldung(`✓ ${n} ${n === 1 ? 'Karte' : 'Karten'} zu deinem Deck hinzugefügt.`);
    } catch (e) {
      setMeldung(e.message);
    } finally {
      setBeschaeftigt(false);
    }
  }

  async function umschalten(id) {
    setMeldung('');
    try {
      await deckAendern(meinDeck.has(id) ? 'entfernen' : 'hinzufuegen', id);
    } catch (e) {
      setMeldung(e.message);
    }
  }

  const offen = offenId && karten?.find((k) => k.id === offenId);

  function schliessen() {
    setOffenId(null);
    setBearbeiten(null);
    setMeldung('');
  }

  async function aenderungSpeichern() {
    const { karte, fehler: f } = karteBereinigen(ausFormular(bearbeiten));
    if (f) { setMeldung(f); return; }
    setBeschaeftigt(true);
    setMeldung('');
    try {
      const r = await api.karteAendern(offen.id, karte);
      karteErsetzen(r.karte);
      setBearbeiten(null);
    } catch (e) {
      setMeldung(e.message);
    } finally {
      setBeschaeftigt(false);
    }
  }

  async function loeschen() {
    setBeschaeftigt(true);
    try {
      const r = await api.karteLoeschen(offen.id);
      karteWeg(offen.id, r);
      setLoeschFrage(false);
      schliessen();
      setMeldung(r.geloescht ? 'Die Karte wurde gelöscht.' : 'Andere haben die Karte in ihrem Deck. Sie wurde nur aus deinem Deck entfernt.');
    } catch (e) {
      setLoeschFrage(false);
      setMeldung(e.message);
    } finally {
      setBeschaeftigt(false);
    }
  }

  if (offen && bearbeiten) {
    return (
      <section className="seite">
        <h1 className="seiten-titel">Karte bearbeiten</h1>
        <KarteFormular wert={bearbeiten} onChange={setBearbeiten} />
        {meldung && <p className="fehler" role="alert">{meldung}</p>}
        <div className="knopf-leiste">
          <button className="knopf haupt gross voll" onClick={aenderungSpeichern} disabled={beschaeftigt}>{beschaeftigt ? 'Wird gespeichert …' : 'Speichern'}</button>
          <button className="knopf gross voll" onClick={() => { setBearbeiten(null); setMeldung(''); }} disabled={beschaeftigt}>Abbrechen</button>
        </div>
      </section>
    );
  }

  if (offen) {
    const drin = meinDeck.has(offen.id);
    const darfAendern = !offen.abo && (offen.eigene || sitzung.rolle === 'lehrerin');
    return (
      <section className="seite">
        <button className="zurueck" onClick={schliessen}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Zurück
        </button>
        <Rueckseite karte={offen} />
        {!offen.meinAbo && (
          <button className={`knopf gross voll ${drin ? '' : 'haupt'}`} onClick={() => umschalten(offen.id)}>
            {drin ? 'Aus meinem Deck entfernen' : 'Zu meinem Deck hinzufügen'}
          </button>
        )}
        {offen.abo && (
          <p className="abo-hinweis">{offen.meinAbo
            ? `Aus deinem Deck in der ${offen.aboGruppe}. Ändern kannst du sie dort; hier ist sie immer aktuell.`
            : `Aus dem Deck von ${offen.abo} (${offen.aboGruppe}). Hier kannst du die Karte lernen und spielen, aber nicht ändern.`}</p>
        )}
        {darfAendern && (
          <div className="knopf-paar">
            <button className="knopf gross" onClick={() => { setBearbeiten(zuFormular(offen)); setMeldung(''); window.scrollTo(0, 0); }}>Bearbeiten</button>
            <button className="knopf gross gefahr" onClick={() => setLoeschFrage(true)}>Löschen</button>
          </div>
        )}
        {meldung && <p className="fehler">{meldung}</p>}

        {loeschFrage && (
          <Modal
            titel="Karte löschen?"
            aktionen={
              <>
                <button className="knopf" onClick={() => setLoeschFrage(false)} disabled={beschaeftigt}>Abbrechen</button>
                <button className="knopf gefahr-voll" onClick={loeschen} disabled={beschaeftigt}>{beschaeftigt ? 'Einen Moment …' : 'Löschen'}</button>
              </>
            }
          >
            <p>
              {sitzung.rolle === 'lehrerin'
                ? `«${offen.wort}» wird für alle gelöscht.`
                : `«${offen.wort}» wird gelöscht. Wenn andere die Karte schon in ihrem Deck haben, wird sie nur aus deinem Deck entfernt.`}
            </p>
          </Modal>
        )}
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

      {fehlende.length > 0 && (
        <button className="knopf voll" onClick={alleHinzufuegen} disabled={beschaeftigt}>
          {beschaeftigt ? 'Einen Moment …' : `${fehlende.length} ${fehlende.length === 1 ? 'Karte' : 'Karten'} zu meinem Deck hinzufügen`}
        </button>
      )}

      <div className="suche">
        <input type="search" placeholder="Wort suchen …" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Wort suchen" />
      </div>

      <div className="ordnung" role="group" aria-label="Reihenfolge">
        <button className={ordnung === 'az' ? 'aktiv' : ''} aria-pressed={ordnung === 'az'} onClick={() => ordnungSetzen('az')}>A–Z</button>
        <button className={ordnung === 'neu' ? 'aktiv' : ''} aria-pressed={ordnung === 'neu'} onClick={() => ordnungSetzen('neu')}>Neueste zuerst</button>
      </div>

      {fehler && (
        <div className="leer">
          <p className="fehler">{fehler}</p>
          <button className="knopf haupt" onClick={laden}>Nochmals versuchen</button>
        </div>
      )}
      {meldung && <p className={meldung.startsWith('✓') ? 'erfolg' : 'fehler'}>{meldung}</p>}
      {!sichtbar && !fehler && <p className="hinweis">Karten werden geladen …</p>}

      {sichtbar && (
        <>
          <p className="hinweis">{titel} · {sichtbar.length} {sichtbar.length === 1 ? 'Karte' : 'Karten'}</p>
          {sichtbar.length > 0 ? (
            <ul className="kartenliste">
              {sichtbar.map((k) => (
                <li key={k.id}>
                  <button onClick={() => setOffenId(k.id)}>
                    <span className="liste-wort">
                      {k.wort}
                      {ordnung === 'neu' && k.erstelltAm && <small className="liste-datum">{datumKurz(k.erstelltAm)}</small>}
                    </span>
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

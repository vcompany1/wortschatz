import { useState } from 'react';
import Modal from './Modal.jsx';
import { useDaten } from '../daten.jsx';
import { senden } from '../lib/sync.js';
import { alleSitzungen, sitzungsSchluessel, istKlasse } from '../lib/sitzung.js';
import { einladungsLink, tageMitKarten, tagKurz } from '../lib/schnupper.js';

export default function Profil({ sitzung, onAbmelden, onWechseln, onBeitreten, onRundgang }) {
  const [frage, setFrage] = useState(false);
  const [wechselt, setWechselt] = useState(false);
  const [tag, setTag] = useState(null);
  const [geteilt, setGeteilt] = useState('');
  const { ich, karten, speicher } = useDaten();
  const eigene = karten?.filter((k) => k.eigene).length;
  const andere = alleSitzungen().filter((s) => sitzungsSchluessel(s) !== sitzungsSchluessel(sitzung));
  const rolle = sitzung.rolle === 'lehrerin'
    ? `${istKlasse(sitzung) ? 'Lehrperson' : 'Gruppenleitung'} · voller Zugriff`
    : 'Lernende/r';

  // Schnupperrunde teilen: nur in der Klasse und nur mit dem Klassen-PIN (nie mit einem Leitungs-PIN).
  const tage = istKlasse(sitzung) && sitzung.rolle === 'schueler' ? tageMitKarten(karten) : [];
  const gewaehlt = tag ?? tage[0]?.tag;

  async function teilen() {
    const url = einladungsLink(window.location.origin, sitzung.pin, gewaehlt);
    const text = `Wie gut kennst du die Wörter vom ${tagKurz(gewaehlt)}? 10 Fragen – spiel mit!`;
    setGeteilt('');
    try {
      if (navigator.share) { await navigator.share({ title: 'Wortschatz', text, url }); return; }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setGeteilt('Link kopiert – jetzt einfach im Chat einfügen.');
    } catch {
      setGeteilt(url);
    }
  }

  // Vor dem Wechsel die ausstehenden Bewertungen dieser Gruppe hochladen (mit dem PIN dieser Gruppe).
  async function wechseln(s) {
    setWechselt(true);
    await senden(speicher);
    onWechseln(s);
  }

  return (
    <section className="seite">
      <h1 className="seiten-titel">Profil</h1>
      <div className="profil-karte">
        <p className="profil-gruppe">{sitzung.gruppe?.name ?? 'Deutschklasse'}</p>
        <p className="profil-name">{sitzung.name}</p>
        <p className="profil-rolle">{rolle}</p>
        {ich && karten && (
          <p className="profil-zahlen">{ich.deck.length} Karten in meinem Deck · {eigene} selbst erstellt</p>
        )}
      </div>

      {andere.length > 0 && (
        <div className="gruppen-wahl">
          <h2>Andere Gruppen</h2>
          <ul className="personen-liste">
            {andere.map((s) => (
              <li key={sitzungsSchluessel(s)}>
                <button disabled={wechselt} onClick={() => wechseln(s)}>
                  <span className="liste-wort">{s.gruppe?.name}</span>
                  <span className="liste-wortart">{wechselt ? 'Einen Moment …' : `als ${s.name} · wechseln`}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tage.length > 0 && (
        <div className="teilen-karte">
          <h2>Schnupperrunde teilen</h2>
          <p className="hinweis">Ein Link für die Klasse: 10 Fragen zu den Wörtern eines Tages – ohne Anmeldung. Danach Vorname eingeben und schon ist man dabei.</p>
          <label className="feld">
            <span className="feld-label">Wörter vom</span>
            <select value={gewaehlt} onChange={(e) => { setTag(e.target.value); setGeteilt(''); }}>
              {tage.map((t) => <option key={t.tag} value={t.tag}>{tagKurz(t.tag)} ({t.anzahl} Wörter)</option>)}
            </select>
          </label>
          <button className="knopf haupt gross voll" onClick={teilen}>Link teilen</button>
          {geteilt && <p className="hinweis teilen-link">{geteilt}</p>}
        </div>
      )}

      <button className="knopf gross voll" onClick={onRundgang}>Rundgang durch die App</button>
      <button className="knopf gross voll" onClick={async () => { await senden(speicher); onBeitreten(); }}>
        Einer weiteren Gruppe beitreten
      </button>
      <button className="knopf gross voll" onClick={() => setFrage(true)}>Abmelden</button>

      {frage && (
        <Modal
          titel="Abmelden?"
          aktionen={
            <>
              <button className="knopf" onClick={() => setFrage(false)}>Abbrechen</button>
              <button className="knopf haupt" onClick={async () => { await senden(speicher); onAbmelden(); }}>Abmelden</button>
            </>
          }
        >
          <p>
            Du meldest dich aus «{sitzung.gruppe?.name ?? 'Deutschklasse'}» ab. Deine Karten bleiben gespeichert.
            Du kannst dich jederzeit wieder mit PIN und Vornamen anmelden.
          </p>
        </Modal>
      )}
    </section>
  );
}

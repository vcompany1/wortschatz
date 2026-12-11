import { useState } from 'react';
import Modal from './Modal.jsx';
import { useDaten } from '../daten.jsx';
import { senden } from '../lib/sync.js';
import { alleSitzungen, sitzungsSchluessel, istKlasse } from '../lib/sitzung.js';

export default function Profil({ sitzung, onAbmelden, onWechseln, onBeitreten }) {
  const [frage, setFrage] = useState(false);
  const [wechselt, setWechselt] = useState(false);
  const { ich, karten, speicher } = useDaten();
  const eigene = karten?.filter((k) => k.eigene).length;
  const andere = alleSitzungen().filter((s) => sitzungsSchluessel(s) !== sitzungsSchluessel(sitzung));
  const rolle = sitzung.rolle === 'lehrerin'
    ? `${istKlasse(sitzung) ? 'Lehrperson' : 'Gruppenleitung'} · voller Zugriff`
    : 'Lernende/r';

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

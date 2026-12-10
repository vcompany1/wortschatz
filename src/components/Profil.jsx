import { useState } from 'react';
import Modal from './Modal.jsx';
import { useDaten } from '../daten.jsx';
import { senden } from '../lib/sync.js';

export default function Profil({ sitzung, onAbmelden }) {
  const [frage, setFrage] = useState(false);
  const { ich, karten } = useDaten();
  const eigene = karten?.filter((k) => k.eigene).length;
  return (
    <section className="seite">
      <h1 className="seiten-titel">Profil</h1>
      <div className="profil-karte">
        <p className="profil-name">{sitzung.name}</p>
        <p className="profil-rolle">{sitzung.rolle === 'lehrerin' ? 'Lehrperson · voller Zugriff' : 'Lernende/r'}</p>
        {ich && karten && (
          <p className="profil-zahlen">{ich.deck.length} Karten in meinem Deck · {eigene} selbst erstellt</p>
        )}
      </div>
      <button className="knopf gross voll" onClick={() => setFrage(true)}>Abmelden</button>

      {frage && (
        <Modal
          titel="Abmelden?"
          aktionen={
            <>
              <button className="knopf" onClick={() => setFrage(false)}>Abbrechen</button>
              <button className="knopf haupt" onClick={async () => { await senden(sitzung.slug); onAbmelden(); }}>Abmelden</button>
            </>
          }
        >
          <p>Deine Karten bleiben gespeichert. Du kannst dich jederzeit wieder mit PIN und Vornamen anmelden.</p>
        </Modal>
      )}
    </section>
  );
}

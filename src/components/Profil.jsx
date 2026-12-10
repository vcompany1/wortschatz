import { useState } from 'react';
import Modal from './Modal.jsx';

export default function Profil({ sitzung, onAbmelden }) {
  const [frage, setFrage] = useState(false);
  return (
    <section className="seite">
      <h1 className="seiten-titel">Profil</h1>
      <div className="profil-karte">
        <p className="profil-name">{sitzung.name}</p>
        <p className="profil-rolle">{sitzung.rolle === 'lehrerin' ? 'Lehrperson · voller Zugriff' : 'Lernende/r'}</p>
      </div>
      <button className="knopf gross voll" onClick={() => setFrage(true)}>Abmelden</button>

      {frage && (
        <Modal
          titel="Abmelden?"
          aktionen={
            <>
              <button className="knopf" onClick={() => setFrage(false)}>Abbrechen</button>
              <button className="knopf haupt" onClick={onAbmelden}>Abmelden</button>
            </>
          }
        >
          <p>Deine Karten bleiben gespeichert. Du kannst dich jederzeit wieder mit PIN und Vornamen anmelden.</p>
        </Modal>
      )}
    </section>
  );
}

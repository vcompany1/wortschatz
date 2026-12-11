import { useState } from 'react';
import { api } from '../api.js';
import Modal from './Modal.jsx';

export default function Login({ onAngemeldet, onAbbrechen = null }) {
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState('');
  const [nachfrage, setNachfrage] = useState(null); // { name } wenn der Name schon existiert

  async function senden(bestaetigt = false) {
    setFehler('');
    setLaedt(true);
    try {
      const r = await api.login(pin.trim(), name.trim(), bestaetigt);
      if (r.existiert && !r.bestaetigt) {
        setNachfrage({ name: r.name });
      } else {
        onAngemeldet({ pin: pin.trim(), slug: r.slug, name: r.name, rolle: r.rolle, gruppe: r.gruppe });
      }
    } catch (e) {
      setFehler(e.message);
    } finally {
      setLaedt(false);
    }
  }

  return (
    <div className="login">
      <div className="login-kopf">
        <img src="/icon.svg" alt="" width="72" height="72" />
        <h1>Wortschatz</h1>
        <p>{onAbbrechen ? 'Einer weiteren Gruppe beitreten' : 'Deutsch lernen mit Lernkarten'}</p>
      </div>

      <form
        className="login-form"
        onSubmit={(e) => {
          e.preventDefault();
          senden(false);
        }}
      >
        <label>
          <span>PIN deiner Gruppe</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]*"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            required
          />
        </label>
        <label>
          <span>Dein Vorname</span>
          <input
            type="text"
            autoComplete="given-name"
            autoCapitalize="words"
            maxLength={30}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Anna"
            required
          />
        </label>
        {fehler && <p className="fehler" role="alert">{fehler}</p>}
        <button className="knopf haupt gross" type="submit" disabled={laedt || !pin || !name.trim()}>
          {laedt ? 'Einen Moment …' : 'Los geht’s'}
        </button>
        {onAbbrechen && (
          <button className="knopf gross" type="button" onClick={onAbbrechen} disabled={laedt}>Abbrechen</button>
        )}
      </form>

      {nachfrage && (
        <Modal
          titel="Diesen Namen gibt es schon"
          aktionen={
            <>
              <button className="knopf" onClick={() => setNachfrage(null)}>Anderen Namen wählen</button>
              <button
                className="knopf haupt"
                onClick={() => {
                  setNachfrage(null);
                  senden(true);
                }}
              >
                Ja, das bin ich
              </button>
            </>
          }
        >
          <p>Bist du <strong>{nachfrage.name}</strong>?</p>
        </Modal>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { apiKonfigurieren } from './api.js';
import { sitzungLaden, sitzungSpeichern, sitzungLoeschen, sitzungWechseln, sitzungsSchluessel, alleSitzungen } from './lib/sitzung.js';
import { einladungLesen } from './lib/schnupper.js';
import { DatenProvider } from './daten.jsx';
import Login from './components/Login.jsx';
import Navigation from './components/Navigation.jsx';
import Karten from './components/Karten.jsx';
import Lernen from './components/Lernen.jsx';
import Profil from './components/Profil.jsx';
import NeueKarte from './components/NeueKarte.jsx';
import Spielen from './components/Spielen.jsx';
import Schnupperrunde from './components/Schnupperrunde.jsx';
import Rundgang from './components/Rundgang.jsx';

/** Einladung aus dem Link lesen und den #-Teil (mit PIN) sofort aus der Adresszeile entfernen. */
function einladungAusLink() {
  const e = einladungLesen(window.location.hash);
  if (e) {
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* egal */ }
  }
  return e;
}
const EINLADUNG_BEIM_START = einladungAusLink();

export default function App() {
  const [einladung, setEinladung] = useState(EINLADUNG_BEIM_START);
  const [sitzung, setSitzung] = useState(() => {
    // Wer schon in dieser Gruppe angemeldet ist, spielt die Schnupperrunde unter seinem Namen.
    const e = EINLADUNG_BEIM_START;
    const passend = e && alleSitzungen().find((s) => s.pin === e.pin);
    return passend ? sitzungWechseln(passend) : sitzungLaden();
  });
  const [tab, setTab] = useState('lernen');
  const [beitreten, setBeitreten] = useState(false); // weitere Gruppe hinzufügen
  const [rundgang, setRundgang] = useState(null); // { tag, ids } während des Rundgangs
  const [lernenNeu, setLernenNeu] = useState(0); // Lernen neu aufbauen, wenn der Rundgang Karten übernimmt

  const abmelden = useCallback(() => {
    setSitzung((s) => (s ? sitzungLoeschen(s) : null));
    setTab('lernen');
  }, []);

  const wechseln = useCallback((s) => {
    setSitzung(sitzungWechseln(s));
    setTab('lernen');
  }, []);

  // api.js muss die Sitzung kennen, bevor die Kinder ihre Anfragen schicken.
  apiKonfigurieren({ aktuelleSitzung: sitzung, abmelden });

  useEffect(() => { window.scrollTo(0, 0); }, [tab, sitzung]);

  // Link geöffnet, während die App schon offen ist (gleiche Seite, nur der #-Teil ändert sich).
  useEffect(() => {
    const neu = () => {
      const e = einladungAusLink();
      if (!e) return;
      const passend = alleSitzungen().find((s) => s.pin === e.pin);
      if (passend) setSitzung(sitzungWechseln(passend));
      setEinladung(e);
    };
    window.addEventListener('hashchange', neu);
    return () => window.removeEventListener('hashchange', neu);
  }, []);

  if (einladung) {
    const mitglied = sitzung && sitzung.pin === einladung.pin ? sitzung : null;
    return (
      <Schnupperrunde
        einladung={einladung}
        sitzung={mitglied}
        onAbbrechen={() => setEinladung(null)}
        onFertig={({ sitzung: s, neu, rundgang: mitRundgang, tag, ids }) => {
          if (neu && s) setSitzung(sitzungSpeichern(s));
          setEinladung(null);
          setTab(mitRundgang ? 'spielen' : 'lernen');
          if (mitRundgang) setRundgang({ tag, ids });
        }}
      />
    );
  }

  if (!sitzung || beitreten) {
    return (
      <Login
        onAbbrechen={sitzung ? () => setBeitreten(false) : null}
        onAngemeldet={(s) => {
          setSitzung(sitzungSpeichern(s));
          setBeitreten(false);
          setTab('lernen');
        }}
      />
    );
  }

  return (
    <DatenProvider key={sitzungsSchluessel(sitzung)} sitzung={sitzung}>
      <div className={`app${rundgang ? ' mit-rundgang' : ''}`}>
        <main className="inhalt">
          {tab === 'lernen' && <Lernen key={lernenNeu} onTab={setTab} />}
          {tab === 'spielen' && <Spielen />}
          {tab === 'neu' && <NeueKarte onTab={setTab} />}
          {tab === 'karten' && <Karten />}
          {tab === 'profil' && (
            <Profil sitzung={sitzung} onAbmelden={abmelden} onWechseln={wechseln} onBeitreten={() => setBeitreten(true)}
              onRundgang={() => { setRundgang({ tag: null, ids: [] }); setTab('spielen'); }} />
          )}
        </main>
        <Navigation tab={tab} onTab={setTab} />
        {rundgang && <Rundgang tag={rundgang.tag} ids={rundgang.ids} onTab={setTab} onUebernommen={() => setLernenNeu((n) => n + 1)} onFertig={() => { setRundgang(null); setTab('lernen'); }} />}
      </div>
    </DatenProvider>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { apiKonfigurieren } from './api.js';
import { sitzungLaden, sitzungSpeichern, sitzungLoeschen, sitzungWechseln, sitzungsSchluessel } from './lib/sitzung.js';
import { DatenProvider } from './daten.jsx';
import Login from './components/Login.jsx';
import Navigation from './components/Navigation.jsx';
import Karten from './components/Karten.jsx';
import Lernen from './components/Lernen.jsx';
import Profil from './components/Profil.jsx';
import NeueKarte from './components/NeueKarte.jsx';
import Spielen from './components/Spielen.jsx';

export default function App() {
  const [sitzung, setSitzung] = useState(sitzungLaden);
  const [tab, setTab] = useState('lernen');
  const [beitreten, setBeitreten] = useState(false); // weitere Gruppe hinzufügen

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
      <div className="app">
        <main className="inhalt">
          {tab === 'lernen' && <Lernen onTab={setTab} />}
          {tab === 'spielen' && <Spielen />}
          {tab === 'neu' && <NeueKarte onTab={setTab} />}
          {tab === 'karten' && <Karten />}
          {tab === 'profil' && (
            <Profil sitzung={sitzung} onAbmelden={abmelden} onWechseln={wechseln} onBeitreten={() => setBeitreten(true)} />
          )}
        </main>
        <Navigation tab={tab} onTab={setTab} />
      </div>
    </DatenProvider>
  );
}

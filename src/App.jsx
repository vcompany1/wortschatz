import { useCallback, useEffect, useState } from 'react';
import { apiKonfigurieren } from './api.js';
import { sitzungLaden, sitzungSpeichern, sitzungLoeschen } from './lib/sitzung.js';
import { DatenProvider } from './daten.jsx';
import Login from './components/Login.jsx';
import Navigation from './components/Navigation.jsx';
import Karten from './components/Karten.jsx';
import Lernen from './components/Lernen.jsx';
import Profil from './components/Profil.jsx';
import Bald from './components/Bald.jsx';

export default function App() {
  const [sitzung, setSitzung] = useState(sitzungLaden);
  const [tab, setTab] = useState('lernen');

  const abmelden = useCallback(() => {
    sitzungLoeschen();
    setSitzung(null);
    setTab('lernen');
  }, []);

  // api.js muss die Sitzung kennen, bevor die Kinder ihre Anfragen schicken.
  apiKonfigurieren({ aktuelleSitzung: sitzung, abmelden });

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  if (!sitzung) {
    return (
      <Login
        onAngemeldet={(s) => {
          sitzungSpeichern(s);
          setSitzung(s);
        }}
      />
    );
  }

  return (
    <DatenProvider key={sitzung.slug} sitzung={sitzung}>
      <div className="app">
        <main className="inhalt">
          {tab === 'lernen' && <Lernen onTab={setTab} />}
          {tab === 'neu' && <Bald titel="Neue Karte" text="Hier erstellst du bald neue Karten: Wort eingeben, die KI schreibt die Rückseite, du prüfst und speicherst." />}
          {tab === 'karten' && <Karten />}
          {tab === 'profil' && <Profil sitzung={sitzung} onAbmelden={abmelden} />}
        </main>
        <Navigation tab={tab} onTab={setTab} />
      </div>
    </DatenProvider>
  );
}

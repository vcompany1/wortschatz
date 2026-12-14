// Rundgang durch die App: wechselt bei jedem Schritt in den passenden Tab, damit man die echte
// Seite dahinter sieht, und erklärt sie in einem Blatt unten. Jederzeit überspringbar; im Profil wiederholbar.
import { useState } from 'react';
import { useDaten } from '../daten.jsx';
import { tagKurz } from '../lib/schnupper.js';

function schritte({ gruppenWort, tag, fehlend }) {
  const s = [
    {
      tab: 'spielen',
      titel: 'Willkommen bei Wortschatz! 👋',
      text: `Unter «Spielen» steht die Rangliste (weiter unten auf dieser Seite). Jeden Montag beginnt eine neue – und alle zusammen haben ein ${gruppenWort}nziel. Wer viel übt, kommt nach oben, nicht nur wer schnell ist.`,
    },
  ];
  if (fehlend.length) {
    s.push({
      tab: 'lernen',
      titel: 'Dein Deck',
      text: `Dein Deck sind die Karten, die du lernst. Möchtest du die ${fehlend.length} Wörter vom ${tagKurz(tag)} gleich übernehmen?`,
      aktion: 'uebernehmen',
    });
  }
  s.push(
    {
      tab: 'lernen',
      titel: 'Lernen: jeden Tag ein paar Karten',
      text: 'Lies das Wort und überleg kurz, was es bedeutet. Dann tippst du auf die Karte und siehst die Rückseite. Danach sagst du ehrlich: schwer, mittel oder leicht. Schwere Karten kommen bald wieder, leichte erst nach ein paar Tagen – so bleiben die Wörter im Kopf.',
    },
    {
      tab: 'neu',
      titel: 'Neue Karte: Wort eintippen, fertig',
      text: 'Ein neues Wort aus dem Unterricht? Schreib es hier hinein. Die KI macht die Rückseite: eine einfache Erklärung auf Deutsch, Artikel, Plural und Beispiele. Du kannst alles ändern, bevor du speicherst. Gibt es das Wort schon, zeigt dir die App die Karte.',
    },
    {
      tab: 'karten',
      titel: `Karten: alles von der ${gruppenWort}`,
      text: `Hier findest du alle Karten der ${gruppenWort}. Oben wählst du ein Deck: alle Karten, deins oder das Deck von jemand anderem. Mit einem Tipp nimmst du Karten in dein Deck.`,
    },
    {
      tab: 'spielen',
      titel: 'Spielen: Runde oder Sprint',
      text: 'Runde: 10 Fragen, richtig und schnell. Sprint: 60 Sekunden, so viele wie möglich. Du kannst mit allen Karten spielen oder mit einem Deck. Das Spiel ändert deinen Lernplan nicht – es ist zum Üben und Spass haben.',
    },
    {
      tab: 'profil',
      titel: 'Tipp: Wortschatz auf den Startbildschirm',
      text: 'iPhone: in Safari unten auf «Teilen» tippen und «Zum Home-Bildschirm» wählen. Android: in Chrome oben rechts auf ⋮ und «Zum Startbildschirm hinzufügen». Dann öffnest du Wortschatz wie eine App.',
      ende: true,
    },
  );
  return s;
}

export default function Rundgang({ tag = null, ids = [], onTab, onFertig, onUebernommen = () => {} }) {
  const { ich, gruppenWort, deckUebernehmen } = useDaten();
  // Einmal beim Start festlegen, damit sich die Schritte nicht verschieben.
  const [liste] = useState(() => schritte({ gruppenWort, tag, fehlend: ids.filter((id) => !ich?.deck.includes(id)) }));
  const [nr, setNr] = useState(0);
  const [laedt, setLaedt] = useState(false);
  const [meldung, setMeldung] = useState('');
  const s = liste[nr];

  function gehe(n) {
    setMeldung('');
    if (n >= liste.length) { onFertig(); return; }
    setNr(n);
    onTab(liste[n].tab);
  }

  async function uebernehmen() {
    setLaedt(true);
    try {
      await deckUebernehmen(ids);
      onUebernommen();
      gehe(nr + 1);
    } catch (e) {
      setMeldung(e.message);
    } finally {
      setLaedt(false);
    }
  }

  return (
    <div className="rundgang" role="dialog" aria-modal="true" aria-labelledby="rundgang-titel">
      <div className="rundgang-blatt">
        <div className="rundgang-punkte" aria-hidden="true">
          {liste.map((_, i) => <span key={i} className={i === nr ? 'aktiv' : ''} />)}
        </div>
        <h2 id="rundgang-titel">{s.titel}</h2>
        <p>{s.text}</p>
        {meldung && <p className="fehler">{meldung}</p>}
        {s.aktion === 'uebernehmen' ? (
          <div className="knopf-leiste">
            <button className="knopf haupt gross" onClick={uebernehmen} disabled={laedt}>
              {laedt ? 'Einen Moment …' : `Ja, ${ids.length} Wörter übernehmen`}
            </button>
            <button className="knopf gross" onClick={() => gehe(nr + 1)} disabled={laedt}>Später</button>
          </div>
        ) : (
          <div className="knopf-paar">
            {s.ende
              ? <span />
              : <button className="knopf gross" onClick={onFertig}>Überspringen</button>}
            <button className="knopf haupt gross" onClick={() => gehe(nr + 1)}>{s.ende ? 'Los geht’s!' : 'Weiter'}</button>
          </div>
        )}
      </div>
    </div>
  );
}

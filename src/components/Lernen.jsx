import { useEffect, useMemo, useState } from 'react';
import { useDaten } from '../daten.jsx';
import { bewerten, nochmal, warteschlange, heuteStr, abstandText } from '../lib/srs.js';
import { merken, senden } from '../lib/sync.js';
import Rueckseite from './Rueckseite.jsx';

const KNOEPFE = [
  { wert: 'schwer', text: 'Schwer' },
  { wert: 'mittel', text: 'Mittel' },
  { wert: 'leicht', text: 'Leicht' },
];

export default function Lernen({ onTab }) {
  const { karten, ich, fehler, laden, fortschrittSetzen, sitzung } = useDaten();
  const [sitzungDaten, setSitzungDaten] = useState(null); // { ids, pos, extraNeu, info, wiederholt: {id: anzahl}, zaehler }
  const [umgedreht, setUmgedreht] = useState(false);
  const heute = heuteStr();

  const kartenNachId = useMemo(() => new Map((karten ?? []).map((k) => [k.id, k])), [karten]);
  const bereit = karten && ich;

  function starten(extraNeu = 0) {
    const deck = ich.deck.filter((id) => kartenNachId.has(id));
    const w = warteschlange(deck, ich.fortschritt, heute, ich.einstellungen?.neuProTag ?? 10, extraNeu);
    setSitzungDaten({ ids: w.ids, pos: 0, extraNeu, info: w, wiederholt: {}, zaehler: { schwer: 0, mittel: 0, leicht: 0 } });
    setUmgedreht(false);
  }

  // Beim ersten Öffnen die Sitzung zusammenstellen.
  useEffect(() => {
    if (bereit && !sitzungDaten) starten(0);
  }, [bereit]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fehler) {
    return (
      <section className="seite">
        <h1 className="seiten-titel">Lernen</h1>
        <div className="leer"><p className="fehler">{fehler}</p><button className="knopf haupt" onClick={laden}>Nochmals versuchen</button></div>
      </section>
    );
  }
  if (!bereit || !sitzungDaten) {
    return <section className="seite"><h1 className="seiten-titel">Lernen</h1><p className="hinweis">Wird geladen …</p></section>;
  }

  const { ids, pos, info, zaehler } = sitzungDaten;
  const deckLeer = !ich.deck.some((id) => kartenNachId.has(id));

  // ---------- Fertig / nichts zu tun ----------
  if (pos >= ids.length) {
    const gelernt = zaehler.schwer + zaehler.mittel + zaehler.leicht;
    const neuNoch = warteschlange(ich.deck.filter((id) => kartenNachId.has(id)), ich.fortschritt, heute, 0).neuUebrig;
    return (
      <section className="seite">
        <h1 className="seiten-titel">Lernen</h1>
        <div className="fertig">
          {deckLeer ? (
            <>
              <p className="leer-gross">Dein Deck ist noch leer</p>
              <p>Füge unter «Karten» Wörter zu deinem Deck hinzu – dann kannst du hier üben.</p>
              <button className="knopf haupt gross voll" onClick={() => onTab('karten')}>Zu den Karten</button>
            </>
          ) : (
            <>
              <p className="fertig-emoji" aria-hidden="true">🎉</p>
              <p className="leer-gross">{gelernt ? 'Fertig für heute!' : 'Heute ist nichts fällig'}</p>
              {gelernt > 0 && (
                <p className="fertig-zahlen">
                  <span className="zahl schwer">{zaehler.schwer} schwer</span>
                  <span className="zahl mittel">{zaehler.mittel} mittel</span>
                  <span className="zahl leicht">{zaehler.leicht} leicht</span>
                </p>
              )}
              {neuNoch > 0 && (
                <button className="knopf gross voll" onClick={() => starten(sitzungDaten.extraNeu + 10)}>
                  Noch {Math.min(10, neuNoch)} neue Karten lernen
                </button>
              )}
              {neuNoch === 0 && <p className="hinweis">Morgen geht es weiter.</p>}
            </>
          )}
        </div>
      </section>
    );
  }

  const id = ids[pos];
  const karte = kartenNachId.get(id);
  const zustand = ich.fortschritt[id];

  const schonWiederholt = sitzungDaten.wiederholt[id] ?? 0;

  function bewerte(wert) {
    const neu = bewerten(zustand, wert, heute);
    const abstand = nochmal(zustand, wert, schonWiederholt);
    fortschrittSetzen(id, neu);
    const anzahl = merken(sitzung.slug, id, neu);
    if (anzahl >= 10) senden(sitzung.slug);

    setSitzungDaten((s) => {
      const naechste = { ...s, pos: s.pos + 1, zaehler: { ...s.zaehler, [wert]: s.zaehler[wert] + 1 } };
      if (abstand) {
        const neueIds = [...s.ids];
        neueIds.splice(Math.min(s.pos + 1 + abstand, neueIds.length), 0, id);
        naechste.ids = neueIds;
        naechste.wiederholt = { ...s.wiederholt, [id]: schonWiederholt + 1 };
      }
      if (naechste.pos >= naechste.ids.length) senden(sitzung.slug);
      return naechste;
    });
    setUmgedreht(false);
    window.scrollTo(0, 0);
  }

  /** Was passiert mit der Karte bei dieser Bewertung? (Text unter dem Knopf) */
  function vorschau(wert) {
    if (nochmal(zustand, wert, schonWiederholt)) return 'gleich nochmal';
    return abstandText(bewerten(zustand, wert, heute, { zufall: () => 0.5 }).intervall);
  }

  return (
    <section className="seite lernen">
      <div className="lernen-kopf">
        <h1 className="seiten-titel">Lernen</h1>
        <p className="hinweis">{pos + 1} / {ids.length}</p>
      </div>
      <div className="fortschrittsbalken" aria-hidden="true"><span style={{ width: `${(pos / ids.length) * 100}%` }} /></div>
      {pos === 0 && <p className="hinweis">Heute fällig: {info.faellig} · Neu: {info.neu}</p>}

      {!umgedreht ? (
        <button className="vorderseite" onClick={() => setUmgedreht(true)}>
          {!zustand && <span className="etikett neu">neu</span>}
          <span className="vorderseite-wort">{karte.wort}</span>
          <span className="vorderseite-wortart">{karte.wortart}</span>
          <span className="vorderseite-tipp">Tippen zum Umdrehen</span>
        </button>
      ) : (
        <>
          <Rueckseite karte={karte} />
          <div className="bewertung" role="group" aria-label="Wie gut wusstest du es?">
            {KNOEPFE.map((b) => (
              <button key={b.wert} className={`knopf bewertung-${b.wert}`} onClick={() => bewerte(b.wert)}>
                <span>{b.text}</span>
                <small>{vorschau(b.wert)}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

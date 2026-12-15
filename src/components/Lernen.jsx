import { useEffect, useMemo, useState } from 'react';
import { useDaten } from '../daten.jsx';
import { bewerten, nochmal, warteschlange, einheiten, istRueck, basisId, heuteStr, abstandText, mischen } from '../lib/srs.js';
import { deckGefiltert, filterOptionen, filterSchluessel, filterAusSchluessel, filterNochGueltig, filterText, GANZES_DECK } from '../lib/filter.js';
import { lueckenTeile } from '../lib/text.js';
import { merken, senden } from '../lib/sync.js';
import Rueckseite from './Rueckseite.jsx';
import DeckStart from './DeckStart.jsx';

const filterSpeicher = (speicher) => `wortschatz.lernfilter.${speicher}`;
function filterLesen(speicher, heute) {
  try { return filterNochGueltig(filterAusSchluessel(localStorage.getItem(filterSpeicher(speicher))), heute); } catch { return GANZES_DECK; }
}

const KNOEPFE = [
  { wert: 'schwer', text: 'Schwer' },
  { wert: 'mittel', text: 'Mittel' },
  { wert: 'leicht', text: 'Leicht' },
];

export default function Lernen({ onTab }) {
  const { karten, ich, fehler, laden, fortschrittSetzen, speicher, gruppenWort } = useDaten();
  const [sitzungDaten, setSitzungDaten] = useState(null); // { ids, pos, extraNeu, info, wiederholt: {id: anzahl}, zaehler }
  const [umgedreht, setUmgedreht] = useState(false);
  const [mehrKarten, setMehrKarten] = useState(false);
  const heute = heuteStr();
  const [filter, setFilter] = useState(() => filterLesen(speicher, heute));
  const gefiltert = filter.art !== 'alle';

  const kartenNachId = useMemo(() => new Map((karten ?? []).map((k) => [k.id, k])), [karten]);
  const bereit = karten && ich;

  /** Alle Lerneinheiten (vorwärts / rückwärts) meines Decks – nur die Karten im gewählten Zeitraum. */
  function meineEinheiten() {
    const deck = deckGefiltert(ich.deck, kartenNachId, filter, heute);
    return einheiten(deck, ich.fortschritt, (id) => Boolean(kartenNachId.get(id)?.luecke));
  }

  // Mit Filter will man genau diese Wörter lernen: dann gilt die Grenze für neue Karten pro Tag nicht.
  const neuProTag = () => (gefiltert ? Infinity : ich.einstellungen?.neuProTag ?? 10);

  function starten(extraNeu = 0) {
    const w = warteschlange(meineEinheiten(), ich.fortschritt, heute, neuProTag(), extraNeu);
    setSitzungDaten({ ids: w.ids, pos: 0, extraNeu, info: w, wiederholt: {}, zaehler: { schwer: 0, mittel: 0, leicht: 0 } });
    setUmgedreht(false);
  }

  /** Üben ohne Wertung: alle Karten des Zeitraums, gemischt; der Lernplan ändert sich nicht. */
  function ueben() {
    const ids = mischen(deckGefiltert(ich.deck, kartenNachId, filter, heute));
    setSitzungDaten({ ids, pos: 0, extraNeu: 0, ueben: true, info: { faellig: 0, neu: 0 }, wiederholt: {}, zaehler: { schwer: 0, mittel: 0, leicht: 0 } });
    setUmgedreht(false);
  }

  function filterSetzen(f) {
    try { localStorage.setItem(filterSpeicher(speicher), filterSchluessel(f)); } catch { /* egal */ }
    setFilter(f);
    setMehrKarten(false);
    setSitzungDaten(null); // neue Sitzung mit dem neuen Filter
  }

  // Beim ersten Öffnen die Sitzung zusammenstellen.
  useEffect(() => {
    if (bereit && !sitzungDaten) starten(0);
  }, [bereit, sitzungDaten]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const optionen = filterOptionen(ich.deck, kartenNachId, heute);
  const imZeitraum = gefiltert ? deckGefiltert(ich.deck, kartenNachId, filter, heute).length : 0;

  const filterWahl = !deckLeer && (
    <label className="lern-filter">
      <span className="sr-only">Welche Karten?</span>
      <select value={filterSchluessel(filter)} onChange={(e) => filterSetzen(filterAusSchluessel(e.target.value))}>
        <optgroup label="Zeitraum">
          {optionen.zeitraeume.map((o) => (
            <option key={filterSchluessel(o.filter)} value={filterSchluessel(o.filter)} disabled={!o.anzahl}>{o.text} ({o.anzahl})</option>
          ))}
        </optgroup>
        {optionen.tage.length > 0 && (
          <optgroup label="Neue Wörter vom">
            {optionen.tage.map((o) => (
              <option key={filterSchluessel(o.filter)} value={filterSchluessel(o.filter)}>{o.text} ({o.anzahl})</option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );

  // ---------- Fertig / nichts zu tun ----------
  if (pos >= ids.length) {
    const gelernt = zaehler.schwer + zaehler.mittel + zaehler.leicht;
    const neuNoch = gefiltert ? 0 : warteschlange(meineEinheiten(), ich.fortschritt, heute, 0).neuUebrig;
    return (
      <section className="seite">
        <h1 className="seiten-titel">Lernen</h1>
        {filterWahl}
        <div className="fertig">
          {deckLeer || mehrKarten ? (
            <DeckStart leer={deckLeer} onTab={onTab} onFertig={() => { setMehrKarten(false); setSitzungDaten(null); }} />
          ) : (
            <>
              <p className="fertig-emoji" aria-hidden="true">🎉</p>
              <p className="leer-gross">
                {sitzungDaten.ueben ? 'Fertig geübt!' : gelernt ? (gefiltert ? 'Geschafft!' : 'Fertig für heute!') : 'Heute ist nichts fällig'}
              </p>
              {gefiltert && !sitzungDaten.ueben && (
                <p className="hinweis">{gelernt ? `Alle fälligen Karten aus «${filterText(filter, heute)}» sind gelernt.` : `In «${filterText(filter, heute)}» ist heute keine Karte fällig.`}</p>
              )}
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
              {neuNoch === 0 && !gefiltert && <p className="hinweis">Morgen geht es weiter.</p>}
              {gefiltert && imZeitraum > 0 && (
                <>
                  <button className="knopf haupt gross voll" onClick={ueben}>
                    {sitzungDaten.ueben ? 'Nochmal üben' : 'Trotzdem üben'} ({imZeitraum} Karten)
                  </button>
                  <p className="hinweis">Üben ohne Wertung: dein Lernplan bleibt, wie er ist.</p>
                  <button className="knopf gross voll" onClick={() => filterSetzen(GANZES_DECK)}>Ganzes Deck lernen</button>
                </>
              )}
              <button className="knopf gross voll" onClick={() => setMehrKarten(true)}>Karten von der {gruppenWort} übernehmen</button>
            </>
          )}
        </div>
      </section>
    );
  }

  const id = ids[pos]; // Lerneinheit: «karten-id» oder «karten-id:r»
  const rueck = istRueck(id);
  const karte = kartenNachId.get(basisId(id));
  const zustand = ich.fortschritt[id];

  const schonWiederholt = sitzungDaten.wiederholt[id] ?? 0;

  function bewerte(wert) {
    const ueben = sitzungDaten.ueben;
    // Beim Üben ohne Wertung nur «schwer» in dieser Sitzung wiederholen; nichts wird gespeichert.
    const abstand = ueben ? (wert === 'schwer' && schonWiederholt < 2 ? 3 : 0) : nochmal(zustand, wert, schonWiederholt);
    if (!ueben) {
      const neu = bewerten(zustand, wert, heute);
      fortschrittSetzen(id, neu);
      const anzahl = merken(speicher, id, neu);
      if (anzahl >= 10) senden(speicher);
    }

    setSitzungDaten((s) => {
      const naechste = { ...s, pos: s.pos + 1, zaehler: { ...s.zaehler, [wert]: s.zaehler[wert] + 1 } };
      if (abstand) {
        const neueIds = [...s.ids];
        neueIds.splice(Math.min(s.pos + 1 + abstand, neueIds.length), 0, id);
        naechste.ids = neueIds;
        naechste.wiederholt = { ...s.wiederholt, [id]: schonWiederholt + 1 };
      }
      if (naechste.pos >= naechste.ids.length && !ueben) senden(speicher);
      return naechste;
    });
    setUmgedreht(false);
    window.scrollTo(0, 0);
  }

  /** Was passiert mit der Karte bei dieser Bewertung? (Text unter dem Knopf) */
  function vorschau(wert) {
    if (sitzungDaten.ueben) return wert === 'schwer' && schonWiederholt < 2 ? 'gleich nochmal' : 'ohne Wertung';
    if (nochmal(zustand, wert, schonWiederholt)) return 'gleich nochmal';
    return abstandText(bewerten(zustand, wert, heute, { zufall: () => 0.5 }).intervall);
  }

  return (
    <section className="seite lernen">
      <div className="lernen-kopf">
        <h1 className="seiten-titel">Lernen</h1>
        <p className="hinweis">{pos + 1} / {ids.length}</p>
      </div>
      {filterWahl}
      <div className="fortschrittsbalken" aria-hidden="true"><span style={{ width: `${(pos / ids.length) * 100}%` }} /></div>
      {sitzungDaten.ueben
        ? <p className="hinweis">Üben ohne Wertung – dein Lernplan ändert sich nicht.</p>
        : pos === 0 && <p className="hinweis">Heute fällig: {info.faellig} · Neu: {info.neu}</p>}

      {!umgedreht ? (
        rueck ? (
          <button className="vorderseite rueckwaerts" onClick={() => setUmgedreht(true)}>
            {!zustand && <span className="etikett neu">neu</span>}
            <span className="vorderseite-frage">Wie heisst das Wort?</span>
            <span className="vorderseite-bedeutung">{karte.bedeutung}</span>
            <span className="vorderseite-luecke">
              {lueckenTeile(karte.luecke.satz, karte.luecke.loesung).map((t, i) =>
                t.text != null ? <span key={i}>{t.text}</span> : <span key={i} className="luecke-leer">______</span>)}
            </span>
            <span className="vorderseite-wortart">{karte.wortart}</span>
            <span className="vorderseite-tipp">{karte.wortart === 'Nomen' ? 'Sag das Wort mit Artikel – dann tippen' : 'Sag das Wort laut – dann tippen'}</span>
          </button>
        ) : (
          <button className="vorderseite" onClick={() => setUmgedreht(true)}>
            {!zustand && <span className="etikett neu">neu</span>}
            <span className="vorderseite-wort">{karte.wort}</span>
            <span className="vorderseite-wortart">{karte.wortart}</span>
            <span className="vorderseite-tipp">Tippen zum Umdrehen</span>
          </button>
        )
      ) : (
        <>
          <Rueckseite karte={karte} mitLuecke={rueck} />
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

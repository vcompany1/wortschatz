// Spiel-Modus: Runde (10 Fragen) oder Sprint (60 s) mit Ranglisten. Getrennt von «Lernen» –
// das Spiel verändert die Wiederholungsplanung nicht. Siehe docs/SPIEL.md.
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useDaten } from '../daten.jsx';
import { MODI, TYPEN, SPRINT_STRAFE_MS, fragenErstellen, istRichtig, punkte as punkteFuer, loesungsText } from '../lib/spiel.js';
import { lueckenTeile } from '../lib/text.js';
import Rangliste, { zeitText } from './Rangliste.jsx';

const FEEDBACK_RICHTIG_MS = 550;
const FEEDBACK_FALSCH_MS = 1700;

// ---------------------------------------------------------------- Spiel
export function Spiel({ fragen, modus, kartenNachId, onFertig, onAbbrechen }) {
  const [index, setIndex] = useState(0);
  const [antworten, setAntworten] = useState([]);
  const [feedback, setFeedback] = useState(null); // { gewaehlt, richtig, plus }
  const [summe, setSumme] = useState(0);
  const [serie, setSerie] = useState(0);
  const [restMs, setRestMs] = useState(MODI.sprint.sekunden * 1000);
  const frageStart = useRef(performance.now());
  const ende = useRef(performance.now() + MODI.sprint.sekunden * 1000);
  const fertig = useRef(false);
  const antwortenRef = useRef([]);
  const feedbackAktiv = useRef(false);

  const frage = fragen[index];
  const karte = kartenNachId.get(frage.id);

  function beenden() {
    if (fertig.current) return;
    fertig.current = true;
    onFertig(antwortenRef.current);
  }

  // Sprint-Uhr
  useEffect(() => {
    if (modus !== 'sprint') return undefined;
    const t = setInterval(() => {
      const rest = ende.current - performance.now();
      setRestMs(Math.max(0, rest));
      if (rest <= 0 && !feedbackAktiv.current) beenden();
    }, 100);
    return () => clearInterval(t);
  }, [modus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { frageStart.current = performance.now(); }, [index]);

  function antworten_(gewaehlt) {
    if (feedback || fertig.current) return;
    const ms = Math.round(performance.now() - frageStart.current);
    const richtig = istRichtig({ typ: frage.typ, gewaehlt }, karte);
    const neueSerie = richtig ? serie + 1 : 0;
    const plus = punkteFuer({ richtig, ms, serie: neueSerie, modus });
    const a = { id: frage.id, typ: frage.typ, gewaehlt, ms };
    antwortenRef.current = [...antwortenRef.current, a];
    setAntworten(antwortenRef.current);
    setSerie(neueSerie);
    setSumme((s) => s + plus);
    setFeedback({ gewaehlt, richtig, plus });
    feedbackAktiv.current = true;
    if (!richtig && modus === 'sprint') ende.current -= SPRINT_STRAFE_MS;

    setTimeout(() => {
      feedbackAktiv.current = false;
      setFeedback(null);
      const zuEnde = modus === 'runde'
        ? index + 1 >= fragen.length
        : performance.now() >= ende.current || index + 1 >= fragen.length;
      if (zuEnde) beenden();
      else setIndex((i) => i + 1);
    }, richtig ? FEEDBACK_RICHTIG_MS : FEEDBACK_FALSCH_MS);
  }

  const optionText = (o) => {
    if (frage.typ === 'artikel') return o;
    const k = kartenNachId.get(o);
    if (frage.typ === 'luecke') return k.luecke.loesung;
    if (frage.typ === 'wortBedeutung') return k.bedeutung;
    return k.wort;
  };

  const optionKlasse = (o) => {
    if (!feedback) return '';
    if (o === frage.richtig) return 'richtig';
    if (o === feedback.gewaehlt) return 'falsch';
    return 'gedimmt';
  };

  const richtigeBisher = antworten.filter((a) => istRichtig(a, kartenNachId.get(a.id))).length;

  return (
    <section className="seite spiel">
      <div className="spiel-kopf">
        <button className="zurueck" onClick={onAbbrechen} aria-label="Spiel abbrechen">✕</button>
        {modus === 'runde'
          ? <span className="spiel-stand">Frage {index + 1} / {fragen.length}</span>
          : <span className={`spiel-uhr ${restMs < 10000 ? 'knapp' : ''}`}>{Math.ceil(restMs / 1000)} s</span>}
        <span className="spiel-punkte">{summe} P.</span>
      </div>
      {modus === 'runde'
        ? <div className="fortschrittsbalken"><span style={{ width: `${(index / fragen.length) * 100}%` }} /></div>
        : <div className="fortschrittsbalken uhr"><span style={{ width: `${(restMs / (MODI.sprint.sekunden * 1000)) * 100}%` }} /></div>}
      <p className="spiel-info">
        {modus === 'sprint' && <span>{richtigeBisher} richtig</span>}
        {serie >= 3 && <span className="serie">🔥 {serie} in Folge</span>}
      </p>

      <div className="frage">
        <p className="frage-titel">{TYPEN[frage.typ].titel}</p>
        {frage.typ === 'artikel' && <p className="frage-wort">{karte.wort}</p>}
        {frage.typ === 'wortBedeutung' && (
          <p className="frage-wort">{karte.wortart === 'Nomen' && karte.artikel ? `${karte.artikel} ${karte.wort}` : karte.wort}</p>
        )}
        {frage.typ === 'bedeutungWort' && (
          <>
            <p className="frage-text">{karte.bedeutung}</p>
            <p className="frage-wortart">{karte.wortart}</p>
          </>
        )}
        {frage.typ === 'luecke' && (
          <p className="frage-text">
            {lueckenTeile(karte.luecke.satz, karte.luecke.loesung).map((t, i) =>
              t.text != null ? <span key={i}>{t.text}</span> : <span key={i} className="luecke-leer">______</span>)}
          </p>
        )}
        {feedback && (
          <p className={`frage-feedback ${feedback.richtig ? 'gut' : 'schlecht'}`}>
            {feedback.richtig ? `Richtig! +${feedback.plus}` : `Richtig wäre: ${loesungsText(frage, karte)}`}
            {!feedback.richtig && modus === 'sprint' && ' (−2 s)'}
          </p>
        )}
      </div>

      <div className={`optionen ${frage.typ === 'artikel' ? 'drei' : ''} ${frage.typ === 'wortBedeutung' ? 'lang' : ''}`}>
        {frage.optionen.map((o) => (
          <button key={o} className={`option ${frage.typ === 'artikel' ? `artikel-${o}` : ''} ${optionKlasse(o)}`}
            onClick={() => antworten_(o)} disabled={Boolean(feedback)}>
            {optionText(o)}
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Countdown
export function Countdown({ onFertig }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    if (n === 0) { onFertig(); return undefined; }
    const t = setTimeout(() => setN((x) => x - 1), 650);
    return () => clearTimeout(t);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="seite countdown"><p key={n} className="countdown-zahl">{n || 'Los!'}</p></section>;
}

// ---------------------------------------------------------------- Ergebnis
function Ergebnis({ ergebnis, lokal, fehlerText, kartenNachId, modus, onNochmal, onZurueck }) {
  const e = ergebnis?.ergebnis;
  const punkte = e?.punkte ?? lokal.punkte;
  const richtig = e?.richtig ?? lokal.richtig;
  const anzahl = e?.fragen ?? lokal.fragen;
  const falsche = (e?.einzeln ?? lokal.einzeln).filter((a) => !a.richtig);

  return (
    <section className="seite">
      <div className="ergebnis-kopf">
        <p className="ergebnis-emoji" aria-hidden="true">{richtig === anzahl && anzahl > 0 ? '🏆' : richtig >= anzahl * 0.7 ? '🎉' : '💪'}</p>
        <p className="ergebnis-punkte">{punkte} Punkte</p>
        <p className="hinweis">
          {richtig} von {anzahl} richtig{modus === 'runde' && ` · ${zeitText(e?.zeitMs ?? lokal.zeitMs)}`}
        </p>
        {ergebnis?.neuerRekordAllzeit && <p className="rekord">Neuer persönlicher Rekord!</p>}
        {!ergebnis?.neuerRekordAllzeit && ergebnis?.neuerRekordWoche && <p className="rekord">Neuer Wochenrekord!</p>}
        {ergebnis?.rangWoche && <p className="hinweis">Platz {ergebnis.rangWoche} von {ergebnis.teilnehmerWoche} diese Woche</p>}
        {fehlerText && <p className="fehler">{fehlerText}</p>}
      </div>

      {falsche.length > 0 && (
        <div className="rang-karte">
          <h3>Das üben wir noch</h3>
          <ul className="fehler-liste">
            {falsche.map((a, i) => {
              const k = kartenNachId.get(a.id);
              if (!k) return null;
              const wort = k.wortart === 'Nomen' && k.artikel ? `${k.artikel} ${k.wort}` : k.wort;
              const satz = a.typ === 'luecke' && k.luecke ? loesungsText({ typ: 'luecke' }, k) : null;
              return (
                <li key={i}>
                  <strong>{wort}</strong>
                  {satz && <em>{satz}</em>}
                  <span>{k.bedeutung}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <button className="knopf haupt gross voll" onClick={onNochmal}>Nochmal spielen</button>
      <button className="knopf gross voll" onClick={onZurueck}>Zur Rangliste</button>
    </section>
  );
}

// ---------------------------------------------------------------- Start + Ablauf
export default function Spielen() {
  const { karten, ich, sitzung } = useDaten();
  const [deck, setDeck] = useState('alle');
  const [modus, setModus] = useState('runde');
  const [personen, setPersonen] = useState([]);
  const [rangliste, setRangliste] = useState(null);
  const [phase, setPhase] = useState('start'); // start | countdown | spiel | ergebnis
  const [fragen, setFragen] = useState([]);
  const [ergebnis, setErgebnis] = useState(null);
  const [lokal, setLokal] = useState(null);
  const [meldung, setMeldung] = useState('');
  const [laedt, setLaedt] = useState(false);

  const kartenNachId = useMemo(() => new Map((karten ?? []).map((k) => [k.id, k])), [karten]);

  useEffect(() => { api.nutzerListe().then((r) => setPersonen(r.nutzer)).catch(() => {}); }, []);

  useEffect(() => {
    if (phase !== 'start') return;
    setRangliste(null);
    api.rangliste(deck, modus).then(setRangliste).catch((e) => setMeldung(e.message));
  }, [deck, modus, phase]);

  const deckName = deck === 'alle' ? 'Alle Karten' : deck === 'mein' ? 'Mein Deck' : `Deck von ${personen.find((p) => p.slug === deck)?.name ?? '…'}`;

  async function starten() {
    setMeldung('');
    setLaedt(true);
    try {
      let ids;
      if (deck === 'alle') ids = karten.map((k) => k.id);
      else if (deck === 'mein') ids = ich.deck;
      else ids = (await api.nutzer(deck)).deck;
      const deckKarten = ids.map((id) => kartenNachId.get(id)).filter(Boolean);
      if (deckKarten.length < 1) { setMeldung('Dieses Deck ist leer.'); return; }
      setFragen(fragenErstellen(deckKarten, karten, modus === 'runde' ? MODI.runde.fragen : 120));
      setErgebnis(null);
      setLokal(null);
      setPhase('countdown');
      window.scrollTo(0, 0);
    } catch (e) {
      setMeldung(e.message);
    } finally {
      setLaedt(false);
    }
  }

  async function spielFertig(antworten) {
    // Lokale Auswertung sofort zeigen, Server rechnet nach und speichert.
    let serie = 0;
    const einzeln = antworten.map((a) => {
      const richtig = istRichtig(a, kartenNachId.get(a.id));
      serie = richtig ? serie + 1 : 0;
      return { ...a, richtig, punkte: punkteFuer({ richtig, ms: a.ms, serie, modus }) };
    });
    setLokal({
      punkte: einzeln.reduce((s, a) => s + a.punkte, 0),
      richtig: einzeln.filter((a) => a.richtig).length,
      fragen: einzeln.length,
      zeitMs: einzeln.reduce((s, a) => s + a.ms, 0),
      einzeln,
    });
    setPhase('ergebnis');
    window.scrollTo(0, 0);
    if (!antworten.length) return;
    try {
      setErgebnis(await api.spielErgebnis(deck, modus, antworten));
      setMeldung('');
    } catch (e) {
      setMeldung(`Das Ergebnis konnte nicht gespeichert werden: ${e.message}`);
    }
  }

  if (!karten || !ich) return <section className="seite"><h1 className="seiten-titel">Spielen</h1><p className="hinweis">Wird geladen …</p></section>;

  if (phase === 'countdown') return <Countdown onFertig={() => setPhase('spiel')} />;
  if (phase === 'spiel') {
    return <Spiel fragen={fragen} modus={modus} kartenNachId={kartenNachId} onFertig={spielFertig} onAbbrechen={() => setPhase('start')} />;
  }
  if (phase === 'ergebnis') {
    return (
      <Ergebnis ergebnis={ergebnis} lokal={lokal} fehlerText={meldung} kartenNachId={kartenNachId} modus={modus}
        onNochmal={starten} onZurueck={() => { setMeldung(''); setPhase('start'); }} />
    );
  }

  const andere = personen.filter((p) => p.slug !== sitzung.slug && p.anzahl > 0);

  return (
    <section className="seite">
      <h1 className="seiten-titel">Spielen</h1>

      <label className="auswahl">
        <span className="sr-only">Mit welchen Karten?</span>
        <select value={deck} onChange={(e) => setDeck(e.target.value)}>
          <option value="alle">Alle Karten ({karten.length})</option>
          <option value="mein">Mein Deck ({ich.deck.length})</option>
          {andere.length > 0 && (
            <optgroup label="Deck von …">
              {andere.map((p) => <option key={p.slug} value={p.slug}>Deck von {p.name} ({p.anzahl})</option>)}
            </optgroup>
          )}
        </select>
      </label>

      <div className="umschalter" role="tablist" aria-label="Spielmodus">
        {Object.entries(MODI).map(([id, m]) => (
          <button key={id} role="tab" aria-selected={modus === id} className={modus === id ? 'aktiv' : ''} onClick={() => setModus(id)}>
            <strong>{m.name}</strong>
            <small>{m.beschreibung}</small>
          </button>
        ))}
      </div>

      <button className="knopf haupt gross voll spiel-start" onClick={starten} disabled={laedt}>
        {laedt ? 'Einen Moment …' : 'Los geht’s!'}
      </button>
      <p className="hinweis klein regeln">
        {modus === 'runde'
          ? 'Richtig: 100 Punkte · schnell (unter 3 s): bis +50 · 3 richtige in Folge: bis +30'
          : 'Richtig: 100 Punkte · Serie: bis +30 · Falsch: −2 Sekunden'}
      </p>
      {meldung && <p className="fehler">{meldung}</p>}

      <Rangliste daten={rangliste} ich={sitzung.slug} deckName={deckName} modus={modus} />
    </section>
  );
}

// Schnupperrunde: per Link direkt in eine Runde mit den Wörtern eines Tages – ohne Anmeldung.
// Danach: Vorname → Ergebnis zählt in der Rangliste → Rundgang durch die App (Rundgang.jsx).
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { MODI, auswerten, fragenErstellen } from '../lib/spiel.js';
import { kartenVomTag, tagKurz } from '../lib/schnupper.js';
import { Spiel, Countdown } from './Spielen.jsx';
import Modal from './Modal.jsx';

export default function Schnupperrunde({ einladung, sitzung, onFertig, onAbbrechen }) {
  const [karten, setKarten] = useState(null);
  const [phase, setPhase] = useState('laden'); // laden | ungueltig | start | countdown | spiel | ergebnis
  const [meldung, setMeldung] = useState('');
  const [fragen, setFragen] = useState([]);
  const [antworten, setAntworten] = useState([]);
  const [lokal, setLokal] = useState(null);
  const [name, setName] = useState('');
  const [laedt, setLaedt] = useState(false);
  const [nachfrage, setNachfrage] = useState(null);
  const [gespeichert, setGespeichert] = useState(null); // { sitzung, rang, von }

  useEffect(() => {
    api.gastKarten(einladung.pin)
      .then((r) => { setKarten(r.karten); setPhase('start'); })
      .catch((e) => { setMeldung(e.status === 401 ? 'Dieser Link funktioniert nicht mehr.' : e.message); setPhase('ungueltig'); });
  }, [einladung.pin]);

  const kartenNachId = useMemo(() => new Map((karten ?? []).map((k) => [k.id, k])), [karten]);
  const vomTag = useMemo(() => kartenVomTag(karten, einladung.tag), [karten, einladung.tag]);

  function starten() {
    setFragen(fragenErstellen(vomTag.karten, karten, MODI.runde.fragen));
    setGespeichert(null);
    setMeldung('');
    setPhase('countdown');
    window.scrollTo(0, 0);
  }

  async function fertig(a) {
    setAntworten(a);
    setLokal(auswerten(a, (id) => kartenNachId.get(id), 'runde'));
    setPhase('ergebnis');
    window.scrollTo(0, 0);
    if (sitzung && a.length) { // schon angemeldet: sofort in die Rangliste
      try { await speichern(sitzung, a); } catch (e) { setMeldung(`Das Ergebnis konnte nicht gespeichert werden: ${e.message}`); }
    }
  }

  async function speichern(s, a = antworten) {
    const r = await api.spielErgebnis('alle', 'runde', a, s);
    setGespeichert({ sitzung: s, rang: r.rangWoche, von: r.teilnehmerWoche });
  }

  async function anmelden(bestaetigt = false) {
    setMeldung('');
    setLaedt(true);
    try {
      const r = await api.login(einladung.pin, name.trim(), bestaetigt);
      if (r.existiert && !r.bestaetigt) { setNachfrage({ name: r.name }); return; }
      const s = { pin: einladung.pin, slug: r.slug, name: r.name, rolle: r.rolle, gruppe: r.gruppe };
      if (antworten.length) await speichern(s);
      else setGespeichert({ sitzung: s, rang: null, von: null });
    } catch (e) {
      setMeldung(e.message);
    } finally {
      setLaedt(false);
    }
  }

  const ids = vomTag.karten.map((k) => k.id);
  const weiter = (rundgang) => onFertig({ sitzung: gespeichert?.sitzung ?? sitzung, neu: !sitzung, rundgang, tag: vomTag.tag, ids });

  if (phase === 'laden') return <div className="login"><p className="hinweis">Einen Moment …</p></div>;

  if (phase === 'ungueltig' || (phase === 'start' && !vomTag.karten.length)) {
    return (
      <div className="login">
        <div className="login-kopf">
          <img src="/icon.svg" alt="" width="72" height="72" />
          <h1>Wortschatz</h1>
          <p>{meldung || 'Für diese Runde gibt es noch keine Wörter.'}</p>
        </div>
        <button className="knopf haupt gross voll" onClick={onAbbrechen}>Zur App</button>
      </div>
    );
  }

  if (phase === 'countdown') return <main className="inhalt"><Countdown onFertig={() => setPhase('spiel')} /></main>;
  if (phase === 'spiel') {
    return (
      <main className="inhalt">
        <Spiel fragen={fragen} modus="runde" kartenNachId={kartenNachId} onFertig={fertig} onAbbrechen={() => setPhase('start')} />
      </main>
    );
  }

  if (phase === 'ergebnis') {
    const { punkte, richtig, fragen: anzahl } = lokal;
    return (
      <main className="inhalt">
        <section className="seite">
          <div className="ergebnis-kopf">
            <p className="ergebnis-emoji" aria-hidden="true">{richtig === anzahl ? '🏆' : richtig >= anzahl * 0.7 ? '🎉' : '💪'}</p>
            <p className="ergebnis-punkte">{punkte} Punkte</p>
            <p className="hinweis">{richtig} von {anzahl} richtig</p>
            {gespeichert?.rang && (
              <p className="schnupper-rang">Platz {gespeichert.rang} von {gespeichert.von} diese Woche!</p>
            )}
          </div>

          {!gespeichert && !sitzung && (
            <form className="login-form schnupper-name" onSubmit={(e) => { e.preventDefault(); anmelden(false); }}>
              <label>
                <span>Wie heisst du? Dann kommst du in die Rangliste deiner Klasse.</span>
                <input type="text" autoComplete="given-name" autoCapitalize="words" maxLength={30}
                  value={name} onChange={(e) => setName(e.target.value)} placeholder="Dein Vorname" required />
              </label>
              {meldung && <p className="fehler" role="alert">{meldung}</p>}
              <button className="knopf haupt gross" type="submit" disabled={laedt || !name.trim()}>
                {laedt ? 'Einen Moment …' : 'In die Rangliste'}
              </button>
              <button className="knopf gross" type="button" onClick={starten} disabled={laedt}>Nochmal spielen</button>
            </form>
          )}

          {gespeichert && !sitzung && (
            <>
              <p className="schnupper-text">
                Willkommen, {gespeichert.sitzung.name}! Mit Wortschatz kannst du jeden Tag die Wörter aus dem Unterricht lernen,
                eigene Karten machen und mit der Klasse spielen.
              </p>
              <button className="knopf haupt gross voll" onClick={() => weiter(true)}>Zeig mir die App</button>
            </>
          )}

          {sitzung && (
            <>
              {!gespeichert && meldung && <p className="fehler">{meldung}</p>}
              <button className="knopf haupt gross voll" onClick={starten}>Nochmal spielen</button>
              <button className="knopf gross voll" onClick={() => weiter(false)}>Zur App</button>
            </>
          )}
        </section>

        {nachfrage && (
          <Modal
            titel="Diesen Namen gibt es schon"
            aktionen={
              <>
                <button className="knopf" onClick={() => setNachfrage(null)}>Anderen Namen wählen</button>
                <button className="knopf haupt" onClick={() => { setNachfrage(null); anmelden(true); }}>Ja, das bin ich</button>
              </>
            }
          >
            <p>Bist du <strong>{nachfrage.name}</strong>?</p>
          </Modal>
        )}
      </main>
    );
  }

  // Start
  return (
    <div className="login">
      <div className="login-kopf">
        <img src="/icon.svg" alt="" width="72" height="72" />
        <h1>Wortschatz</h1>
        <p className="schnupper-titel">Wie gut kennst du die Wörter vom {tagKurz(vomTag.tag)}?</p>
        <p>{MODI.runde.fragen} Fragen · {vomTag.karten.length} Wörter aus dem Unterricht · schnell sein gibt Bonuspunkte</p>
      </div>
      <button className="knopf haupt gross voll" onClick={starten}>Los geht’s!</button>
      {sitzung
        ? <p className="hinweis zentriert">Du spielst als {sitzung.name}.</p>
        : <button className="knopf gross voll" onClick={onAbbrechen}>Ich bin schon dabei</button>}
    </div>
  );
}

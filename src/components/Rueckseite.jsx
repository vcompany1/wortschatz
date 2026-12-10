import { useEffect, useState } from 'react';
import { sprechen, stoppen, kannSprechen } from '../lib/sprechen.js';
import { lueckenTeile } from '../lib/text.js';

/** Titel der Rückseite: bei Nomen mit farbigem Artikel. */
export function titelText(k) {
  return k.wortart === 'Nomen' && k.artikel ? `${k.artikel} ${k.wort}` : k.wort;
}

function Liste({ titel, eintraege }) {
  if (!eintraege?.length) return null;
  return (
    <div className="abschnitt">
      <h3>{titel}</h3>
      <p>{eintraege.join(' · ')}</p>
    </div>
  );
}

export default function Rueckseite({ karte: k, mitLuecke = false }) {
  const [spricht, setSpricht] = useState(false);
  useEffect(() => () => stoppen(), []);

  function vorlesen() {
    if (spricht) { stoppen(); setSpricht(false); return; }
    setSpricht(true);
    sprechen([titelText(k), ...(k.beispiele ?? [])], () => setSpricht(false));
  }

  const unterzeile = [
    k.wortart,
    k.wortart === 'Nomen' && k.plural ? (k.plural === 'kein Plural' ? 'kein Plural' : `Pl.: ${k.plural}`) : null,
  ].filter(Boolean).join(' · ');

  return (
    <article className="rueckseite">
      <header className="rueckseite-kopf">
        <div>
          <h2 className="rueckseite-titel">
            {k.wortart === 'Nomen' && k.artikel && <span className={`artikel artikel-${k.artikel}`}>{k.artikel} </span>}
            {k.wort}
          </h2>
          <p className="unterzeile">{unterzeile}</p>
          {k.formen && <p className="formen">{k.formen}</p>}
          {k.rektion && <p className="formen">{k.rektion}</p>}
          {k.merkmale?.length > 0 && (
            <p className="merkmale">{k.merkmale.map((m) => <span key={m} className="etikett">{m}</span>)}</p>
          )}
        </div>
        {kannSprechen() && (
          <button className={`knopf rund ${spricht ? 'aktiv' : ''}`} onClick={vorlesen} aria-label={spricht ? 'Vorlesen stoppen' : 'Vorlesen'}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {spricht
                ? <path d="M7 7h10v10H7z" />
                : <path d="M4 9v6h4l5 4V5L8 9H4z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11" />}
            </svg>
          </button>
        )}
      </header>

      {mitLuecke && k.luecke && (
        <p className="luecke-gefuellt">
          {lueckenTeile(k.luecke.satz, k.luecke.loesung).map((t, i) =>
            t.text != null ? <span key={i}>{t.text}</span> : <mark key={i}>{t.loesung}</mark>)}
        </p>
      )}

      <div className="abschnitt">
        <h3>Bedeutung</h3>
        <p className="bedeutung">{k.bedeutung}</p>
      </div>

      {k.beispiele?.length > 0 && (
        <div className="abschnitt">
          <h3>Beispiele</h3>
          <ul className="beispiele">
            {k.beispiele.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
        </div>
      )}

      <Liste titel="Ähnlich" eintraege={k.aehnlich} />
      <Liste titel="Gegenteil" eintraege={k.gegenteil} />
      <Liste titel="Wortfamilie" eintraege={k.wortfamilie} />

      {k.achtung && (
        <div className="achtung">
          <h3>Achtung</h3>
          <p>{k.achtung}</p>
        </div>
      )}
    </article>
  );
}

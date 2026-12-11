import { useState } from 'react';
import { useDaten } from '../daten.jsx';

const MEDAILLEN = ['🥇', '🥈', '🥉'];

export const zeitText = (ms) => {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${s} s`;
};

/** Top 10 und die eigene Zeile (falls weiter unten), danach alle, die noch nicht gespielt haben. */
function Liste({ zeilen, ich, wert, leerText, ohne = [], ohneWert = 'noch nicht gespielt' }) {
  if (!zeilen.length && !ohne.length) return <p className="hinweis rangliste-leer">{leerText}</p>;
  const meinIndex = zeilen.findIndex((z) => z.slug === ich);
  const sichtbar = zeilen.slice(0, 10).map((z, i) => ({ ...z, platz: i + 1 }));
  if (meinIndex >= 10) sichtbar.push({ ...zeilen[meinIndex], platz: meinIndex + 1, abstand: true });
  return (
    <ol className="rangliste">
      {sichtbar.map((z) => (
        <li key={z.slug} className={`${z.slug === ich ? 'ich' : ''} ${z.abstand ? 'abstand' : ''}`}>
          <span className="platz">{MEDAILLEN[z.platz - 1] ?? z.platz}</span>
          <span className="rang-name">{z.name}{z.slug === ich ? ' (du)' : ''}</span>
          <span className="rang-wert">{wert(z)}</span>
        </li>
      ))}
      {ohne.map((z) => (
        <li key={z.slug} className={`ohne-spiel ${z.slug === ich ? 'ich' : ''}`}>
          <span className="platz">–</span>
          <span className="rang-name">{z.name}{z.slug === ich ? ' (du)' : ''}</span>
          <span className="rang-wert">{ohneWert}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Rangliste({ daten, ich, deckName, modus }) {
  const [zeitraum, setZeitraum] = useState('woche');
  const { gruppenWort } = useDaten();
  if (!daten) return <p className="hinweis">Rangliste wird geladen …</p>;
  const { deck, gesamt, gesamtOhne = [], klasse } = daten;
  const rekord = daten.ich?.rekordWoche;
  const rekordAllzeit = daten.ich?.rekordAllzeit;
  const prozent = Math.min(100, Math.round((klasse.richtig / klasse.ziel) * 100));

  return (
    <div className="ranglisten">
      {(rekord || rekordAllzeit) && (
        <p className="eigener-rekord">
          Dein Rekord hier: {rekord ? <strong>{rekord.punkte} P. diese Woche</strong> : 'diese Woche noch keiner'}
          {rekordAllzeit && ` · bester: ${rekordAllzeit.punkte} P.`} – schlag dich selbst!
        </p>
      )}
      <section className="rang-karte klassenziel">
        <h3>{gruppenWort}nziel diese Woche</h3>
        <p><strong>{klasse.richtig}</strong> von {klasse.ziel} richtigen Antworten – alle zusammen</p>
        <div className="ziel-balken" aria-hidden="true"><span style={{ width: `${prozent}%` }} /></div>
        {prozent >= 100 && <p className="erfolg">Geschafft! 🎉</p>}
      </section>

      {deck ? (
        <section className="rang-karte">
          <div className="rang-kopf">
            <h3>{deckName} · {modus === 'runde' ? 'Runde' : 'Sprint'}</h3>
            <div className="umschalter klein" role="tablist">
              <button role="tab" aria-selected={zeitraum === 'woche'} className={zeitraum === 'woche' ? 'aktiv' : ''} onClick={() => setZeitraum('woche')}>Woche</button>
              <button role="tab" aria-selected={zeitraum === 'allzeit'} className={zeitraum === 'allzeit' ? 'aktiv' : ''} onClick={() => setZeitraum('allzeit')}>Allzeit</button>
            </div>
          </div>
          <Liste
            zeilen={deck[zeitraum]}
            ohne={deck[`${zeitraum}Ohne`] ?? []}
            ich={ich}
            wert={(z) => (modus === 'runde' ? `${z.punkte} P.` : `${z.punkte} P. · ${z.richtig} richtig`)}
            leerText={zeitraum === 'woche' ? 'Diese Woche hat hier noch niemand gespielt. Sei die/der Erste!' : 'Noch keine Ergebnisse.'}
          />
        </section>
      ) : (
        <p className="hinweis">«Mein Deck» ist für alle anders – es zählt deshalb nur für die Wochenwertung unten.</p>
      )}

      <section className="rang-karte">
        <h3>Wochenwertung · richtige Antworten</h3>
        <p className="hinweis klein">Alle Spiele zählen. Wer viel übt, kommt nach oben – nicht nur wer schnell ist.</p>
        <Liste zeilen={gesamt} ohne={gesamtOhne} ohneWert="0 ✓" ich={ich} wert={(z) => `${z.richtig} ✓`} leerText="Diese Woche hat noch niemand gespielt." />
      </section>
      <p className="hinweis klein">Die Wochenranglisten beginnen jeden Montag neu.</p>
    </div>
  );
}

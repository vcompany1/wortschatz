// Formular zum Prüfen und Bearbeiten einer Karte (Entwurf der KI oder bestehende Karte).
import { WORTARTEN, MERKMALE, ARTIKEL } from '../lib/karte.js';

const LISTEN = ['aehnlich', 'gegenteil', 'wortfamilie'];

/** Karte → Formularzustand (Listen als Text mit Kommas). */
export function zuFormular(k) {
  const f = { ...k };
  for (const l of LISTEN) f[l] = (k[l] ?? []).join(', ');
  f.beispiele = [k.beispiele?.[0] ?? '', k.beispiele?.[1] ?? ''];
  f.lueckeSatz = k.luecke?.satz ?? '';
  f.lueckeLoesung = k.luecke?.loesung ?? '';
  return f;
}

/** Formularzustand → Karte (wird danach mit karteBereinigen geprüft). */
export function ausFormular(f) {
  const { lueckeSatz, lueckeLoesung, ...rest } = f;
  return {
    ...rest,
    beispiele: f.beispiele.filter((b) => b.trim()),
    luecke: lueckeSatz.trim() || lueckeLoesung.trim() ? { satz: lueckeSatz, loesung: lueckeLoesung } : null,
  };
}

function Feld({ label, hilfe, children }) {
  return (
    <label className="feld">
      <span className="feld-label">{label}</span>
      {children}
      {hilfe && <span className="feld-hilfe">{hilfe}</span>}
    </label>
  );
}

export default function KarteFormular({ wert: f, onChange }) {
  const setzen = (feld, v) => onChange({ ...f, [feld]: v });
  const istNomen = f.wortart === 'Nomen';
  const istVerb = f.wortart === 'Verb';

  return (
    <div className="formular">
      <Feld label="Wort (Vorderseite)" hilfe={istNomen ? 'Ohne Artikel, z. B. «Erziehung».' : null}>
        <input type="text" value={f.wort} onChange={(e) => setzen('wort', e.target.value)} />
      </Feld>

      <Feld label="Wortart">
        <select value={f.wortart} onChange={(e) => setzen('wortart', e.target.value)}>
          {WORTARTEN.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </Feld>

      {istNomen && (
        <div className="feld-zeile">
          <div className="feld">
            <span className="feld-label">Artikel</span>
            <div className="artikel-wahl" role="radiogroup" aria-label="Artikel">
              {ARTIKEL.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={f.artikel === a}
                  className={`artikel-knopf artikel-${a} ${f.artikel === a ? 'gewaehlt' : ''}`} onClick={() => setzen('artikel', a)}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <Feld label="Plural" hilfe="Mit Artikel, z. B. «die Ergebnisse», oder «kein Plural».">
            <input type="text" value={f.plural ?? ''} onChange={(e) => setzen('plural', e.target.value)} />
          </Feld>
        </div>
      )}

      {istVerb && (
        <div className="feld">
          <span className="feld-label">Merkmale</span>
          <div className="merkmal-wahl">
            {MERKMALE.map((m) => (
              <label key={m} className="haekchen">
                <input type="checkbox" checked={f.merkmale?.includes(m) ?? false}
                  onChange={(e) => setzen('merkmale', e.target.checked ? [...(f.merkmale ?? []), m] : (f.merkmale ?? []).filter((x) => x !== m))} />
                {m}
              </label>
            ))}
          </div>
        </div>
      )}

      {(istVerb || f.formen) && (
        <Feld label="Formen" hilfe="z. B. «streicht – strich – hat gestrichen»">
          <input type="text" value={f.formen ?? ''} onChange={(e) => setzen('formen', e.target.value)} />
        </Feld>
      )}

      <Feld label="Rektion (Präposition, Kasus)" hilfe="Optional, z. B. «sich nach etw. (Dat.) erkundigen»">
        <input type="text" value={f.rektion ?? ''} onChange={(e) => setzen('rektion', e.target.value)} />
      </Feld>

      <Feld label="Bedeutung" hilfe="Einfaches Deutsch, ohne das Wort selbst.">
        <textarea rows={3} value={f.bedeutung} onChange={(e) => setzen('bedeutung', e.target.value)} />
      </Feld>

      <Feld label="Beispiel 1">
        <textarea rows={2} value={f.beispiele[0]} onChange={(e) => setzen('beispiele', [e.target.value, f.beispiele[1]])} />
      </Feld>
      <Feld label="Beispiel 2">
        <textarea rows={2} value={f.beispiele[1]} onChange={(e) => setzen('beispiele', [f.beispiele[0], e.target.value])} />
      </Feld>

      <Feld label="Lückensatz" hilfe="Ein neuer Satz mit ___ für das Wort. Für «Wie heisst das Wort?».">
        <textarea rows={2} value={f.lueckeSatz} onChange={(e) => setzen('lueckeSatz', e.target.value)} />
      </Feld>
      <Feld label="Lösung für die Lücke" hilfe="Genau die Form im Satz. Zwei Lücken: «habt … vor».">
        <input type="text" value={f.lueckeLoesung} onChange={(e) => setzen('lueckeLoesung', e.target.value)} />
      </Feld>

      <Feld label="Ähnlich" hilfe="Mit Kommas trennen.">
        <input type="text" value={f.aehnlich} onChange={(e) => setzen('aehnlich', e.target.value)} />
      </Feld>
      <Feld label="Gegenteil" hilfe="Mit Kommas trennen.">
        <input type="text" value={f.gegenteil} onChange={(e) => setzen('gegenteil', e.target.value)} />
      </Feld>
      <Feld label="Wortfamilie" hilfe="Mit Kommas trennen.">
        <input type="text" value={f.wortfamilie} onChange={(e) => setzen('wortfamilie', e.target.value)} />
      </Feld>
      <Feld label="Achtung" hilfe="Optional: Verwechslungen, feste Verbindungen, CH/DE.">
        <textarea rows={2} value={f.achtung ?? ''} onChange={(e) => setzen('achtung', e.target.value)} />
      </Feld>
    </div>
  );
}

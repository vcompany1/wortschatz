// Aussprache mit der Stimme des Geräts (Web Speech API), gratis und ohne Server.

let stimme = null;

function stimmeWaehlen() {
  if (typeof speechSynthesis === 'undefined') return null;
  const alle = speechSynthesis.getVoices();
  return (
    alle.find((v) => v.lang === 'de-CH') ||
    alle.find((v) => v.lang === 'de-DE') ||
    alle.find((v) => v.lang?.toLowerCase().startsWith('de')) ||
    null
  );
}

if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.onvoiceschanged = () => { stimme = stimmeWaehlen(); };
}

export const kannSprechen = () => typeof speechSynthesis !== 'undefined';

/** Abkürzungen ausschreiben, damit sie richtig vorgelesen werden. */
export function zumVorlesen(text) {
  return String(text)
    .replace(/\betw\./g, 'etwas')
    .replace(/\bjdm\./g, 'jemandem')
    .replace(/\bjdn\./g, 'jemanden')
    .replace(/\bjds\./g, 'jemandes')
    .replace(/[()]/g, '')
    .replace(/\s\/\s/g, ' oder ')
    .replace(/–/g, ',');
}

/** Liest die Texte nacheinander vor. fertig() wird am Ende aufgerufen. */
export function sprechen(texte, fertig = () => {}) {
  if (!kannSprechen()) return fertig();
  speechSynthesis.cancel();
  stimme = stimme || stimmeWaehlen();
  const liste = (Array.isArray(texte) ? texte : [texte]).filter(Boolean);
  liste.forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(zumVorlesen(t));
    u.lang = stimme?.lang || 'de-DE';
    if (stimme) u.voice = stimme;
    u.rate = 0.9;
    if (i === liste.length - 1) { u.onend = fertig; u.onerror = fertig; }
    speechSynthesis.speak(u);
  });
}

export function stoppen() {
  if (kannSprechen()) speechSynthesis.cancel();
}

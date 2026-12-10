import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';

// App-Cache: eine neue Version wird im Hintergrund geladen und sofort übernommen (Seite lädt einmal neu).
// Ausstehende Bewertungen liegen im localStorage und gehen dabei nicht verloren.
// Nach neuen Versionen schauen: beim Start, bei jeder Rückkehr in die App und jede Stunde.
// Sobald eine neue Version die Kontrolle übernimmt: einmal neu laden.
if ('serviceWorker' in navigator) {
  const hatteKontrolle = Boolean(navigator.serviceWorker.controller);
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hatteKontrolle || neuGeladen) return; // erste Installation: nichts tun
    neuGeladen = true;
    window.location.reload();
  });
}

registerSW({
  immediate: true,
  onRegisteredSW(_url, registrierung) {
    if (!registrierung) return;
    const pruefen = () => registrierung.update().catch(() => {});
    setInterval(pruefen, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') pruefen();
    });
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // Registrierung in src/main.jsx (mit automatischem Neuladen)
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Wortschatz',
        short_name: 'Wortschatz',
        description: 'Lernkarten für den Wortschatz unserer Deutschklasse',
        lang: 'de-CH',
        start_url: '/',
        display: 'standalone',
        background_color: '#f6f4ef',
        theme_color: '#0f5f5c',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Neue Version sofort aktivieren (src/main.jsx lädt die Seite dann einmal neu).
        skipWaiting: true,
        clientsClaim: true,
        // Die API nie aus dem Cache bedienen.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.js', 'api/**/*.test.js'],
  },
});

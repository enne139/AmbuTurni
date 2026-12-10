/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Una sola versione per Flutter e React: quella di pubspec.yaml, l'unica che
// il processo di release alza (regola 9 del CLAUDE.md). react/package.json
// non conta: era rimasto a 0.1.0 mentre le release andavano avanti.
// Nell'immagine Docker lo stage di React copia anche pubspec.yaml.
const versione = /^version:\s*(\S+)/m.exec(readFileSync(new URL('../pubspec.yaml', import.meta.url), 'utf8'))?.[1]
if (!versione) throw new Error('Versione non trovata in pubspec.yaml')

// Indirizzo da cui si serve l'app. Nell'immagine Docker la versione React sta
// sotto /v2/, accanto a quella Flutter che resta alla radice. Per l'APK
// (Capacitor) si costruirà con `vite build --base=./`.
const BASE = '/v2/'

export default defineConfig({
  base: BASE,
  define: {
    __VERSIONE_APP__: JSON.stringify(versione),
  },
  plugins: [
    react(),
    VitePWA({
      // "prompt" e non "autoUpdate": l'aggiornamento ricarica la pagina, e a
      // metà di un modulo si perderebbe quello che si sta scrivendo. L'app
      // mostra un avviso con il pulsante Aggiorna (AvvisoAggiornamento).
      registerType: 'prompt',
      // Scope /v2/: questo service worker non tocca la versione Flutter alla
      // radice, e il suo non tocca questa.
      scope: BASE,
      includeAssets: ['favicon.png'],
      // .json e non .webmanifest: il mime.types di nginx non conosce
      // l'estensione .webmanifest e la servirebbe come application/octet-stream.
      manifestFilename: 'manifest.json',
      manifest: {
        // id diverso da quello Flutter: il browser le tratta come due app
        // installabili separate.
        id: BASE,
        name: 'AmbuTurni v2',
        short_name: 'AmbuTurni v2',
        description: 'App per la gestione di turni e assistenze in ambulanza.',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#1a1a2e',
        theme_color: '#1a1a2e',
        lang: 'it',
        icons: [
          { src: 'icons/Icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/Icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/Icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/Icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tutto in cache, wasm di SQLite compreso: l'app si apre anche senza
        // rete. I nomi dei file hanno l'hash, quindi niente versioni vecchie
        // servite per errore (il problema della build Flutter).
        globPatterns: ['**/*.{js,css,html,wasm,png,svg,ico,json}'],
        // Varianti di SQLite Wasm che l'app non usa (Worker API #1 e VFS
        // "opfs" con COOP/COEP): Vite le emette lo stesso, ma in cache
        // occuperebbero 250 KB per niente.
        globIgnores: ['**/sqlite3-worker1-*.js', '**/sqlite3-opfs-async-proxy-*.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${BASE}index.html`,
        navigateFallbackAllowlist: [/^\/v2\//],
      },
    }),
  ],
  optimizeDeps: {
    // SQLite Wasm cerca il suo .wasm accanto al proprio modulo: il
    // pre-bundling di Vite in sviluppo lo sposterebbe e romperebbe il percorso.
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
  },
})

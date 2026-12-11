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

// Indirizzo da cui si serve l'app: la radice. Dal 2026-12-10 la versione React
// ha preso il posto di quella Flutter, che resta per un po' su /v1/; prima
// React stava sotto /v2/ (vedi nginx.conf).
const BASE = '/'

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
      // Scope /: lo stesso del vecchio service worker Flutter, che questo
      // sostituisce (public/flutter_service_worker.js toglie quello rimasto).
      scope: BASE,
      // .json e non .webmanifest: il mime.types di nginx non conosce
      // l'estensione .webmanifest e la servirebbe come application/octet-stream.
      manifestFilename: 'manifest.json',
      manifest: {
        // Stessa identità del manifest Flutter (senza id, valeva il suo
        // start_url, cioè /) e stesso nome: le app già installate dal sito
        // diventano questa senza reinstallarle.
        id: BASE,
        name: 'AmbuTurni',
        short_name: 'AmbuTurni',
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
        // Nemmeno i service worker che tolgono quelli vecchi (Flutter e /v2/):
        // servono solo al browser che controlla gli aggiornamenti.
        globIgnores: [
          '**/sqlite3-worker1-*.js',
          '**/sqlite3-opfs-async-proxy-*.js',
          'flutter_service_worker.js',
          'v2/**',
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${BASE}index.html`,
        // Pagine che non sono dell'app, sempre dalla rete: backend (/api/ e la
        // pagina admin), la versione Flutter su /v1/ e /v2/, che nginx
        // rimanda alla radice.
        navigateFallbackDenylist: [/^\/api\//, /^\/admin\//, /^\/v1(\/|$)/, /^\/v2(\/|$)/],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Le librerie che servono all'avvio (React, router, MUI) in un file
          // a parte: cambiano solo quando si aggiornano, quindi a ogni
          // release il telefono riscarica solo il codice dell'app. Le
          // librerie delle singole schermate (markdown, codici a barre,
          // mappa) restano nei loro pezzi, caricati quando servono.
          groups: [{ name: 'vendor', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|@mui|@emotion|@babel[\\/]runtime|@popperjs|clsx|prop-types|react-is|react-transition-group|stylis)[\\/]/ }],
        },
      },
    },
  },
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
    // Fuso dei volontari: i test su date e calendario (ora legale compresa)
    // danno lo stesso risultato su ogni computer.
    env: { TZ: 'Europe/Rome' },
    // npm run coverage: quali righe i test non toccano (report in coverage/).
    coverage: { include: ['src/**/*.{ts,tsx}'], exclude: ['src/**/*.test.ts', 'src/test/**'], reporter: ['text-summary', 'html'] },
  },
})

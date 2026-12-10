// Al posto del service worker della versione Flutter, che stava alla radice
// del sito fino alla 1.27.0. Ora alla radice c'è React: un browser che ha
// ancora registrato il service worker Flutter, quando controlla se è
// cambiato, scarica questo. Questo cancella le cache di Flutter, toglie se
// stesso e ricarica le pagine aperte, che così arrivano a React. Le build
// Flutter recenti hanno già un service worker che si toglie da solo; questo
// copre i browser rimasti a uno più vecchio. Va lasciato: se il file sparisse
// (404), il browser terrebbe il service worker vecchio.
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nomi = await caches.keys()
      await Promise.all(nomi.filter((nome) => nome.startsWith('flutter-')).map((nome) => caches.delete(nome)))
      await self.registration.unregister()
      const finestre = await self.clients.matchAll({ type: 'window' })
      for (const finestra of finestre) finestra.navigate(finestra.url)
    })(),
  )
})

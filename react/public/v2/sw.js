// Al posto del service worker di React quando stava sotto /v2/ (fino alla
// 1.27.0). Ora React è alla radice e nginx rimanda /v2/ lì, ma il vecchio
// service worker continuerebbe a servire l'app dalla sua cache. Quando il
// browser controlla se è cambiato scarica questo, che cancella le cache di
// quello scope (Workbox mette lo scope nel nome), toglie se stesso e ricarica
// le pagine aperte, che così passano dal rimando di nginx. Va lasciato finché
// qualcuno può avere ancora la versione installata da /v2/.
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nomi = await caches.keys()
      const scope = self.registration.scope
      await Promise.all(nomi.filter((nome) => nome.includes(scope)).map((nome) => caches.delete(nome)))
      await self.registration.unregister()
      const finestre = await self.clients.matchAll({ type: 'window' })
      for (const finestra of finestre) finestra.navigate(finestra.url)
    })(),
  )
})

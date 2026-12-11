import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErroreSchermata } from './componenti/ErroreSchermata'
// Prima di React: trattiene l'evento di installazione del browser.
import './utils/installazione'

// Una schermata caricata a parte non si scarica: di solito è uscita una
// versione nuova e i file vecchi non ci sono più. Si ricarica la pagina
// una volta; se fallisce di nuovo entro un minuto si lascia l'errore alla
// schermata (ErroreSchermata), per non ricaricare all'infinito senza rete.
window.addEventListener('vite:preloadError', (evento) => {
  const CHIAVE = 'ricaricato_per_aggiornamento'
  try {
    const ultima = Number(sessionStorage.getItem(CHIAVE) ?? 0)
    if (Date.now() - ultima < 60_000) return
    sessionStorage.setItem(CHIAVE, String(Date.now()))
  } catch {
    return
  }
  evento.preventDefault()
  location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErroreSchermata>
      <App />
    </ErroreSchermata>
  </StrictMode>,
)

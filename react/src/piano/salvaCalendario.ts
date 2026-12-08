import { backendUrl } from '../utils/prefs'
import { normalizzaUrl } from '../utils/backend'
import { salvaFile } from '../utils/file'
import { urlCalendarioBackend } from './calendarioIcs'

// Consegna di un file .ics nel browser (salvaCalendarioPiattaforma della
// versione Flutter). Sul computer si scarica e si apre col calendario. Sui
// telefoni un download di .ics spesso non finisce nel calendario: il file
// passa dal backend, che lo rimanda come vera risposta text/calendar e così
// iOS propone "Aggiungi al calendario" e Android l'app che lo importa.

/** iPhone/iPad; iPadOS in Safari si presenta come un Mac, lo tradisce il touch. */
function ios(): boolean {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true
  return navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1
}

/** Web app aperta dall'icona sulla Home: navigator.standalone è il segnale storico di iOS. */
function standalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
}

/** Da chiamare dentro il click (o subito dopo): window.open fuori da un gesto viene bloccato. */
export function salvaCalendario(ics: string, nomeFile: string): void {
  const iOS = ios()
  const android = navigator.userAgent.includes('Android')
  const backend = normalizzaUrl(backendUrl())
  if ((iOS || android) && backend) {
    const url = urlCalendarioBackend(backend, ics, nomeFile, android)
    // In Safari una nuova scheda per il calendario resta vuota dietro il
    // foglio "Aggiungi"; nella web app installata invece cambiare pagina
    // farebbe uscire dall'app, quindi lì si apre fuori.
    if (iOS && !standalone()) location.href = url
    else window.open(url, '_blank')
    return
  }
  salvaFile(ics, nomeFile, 'text/calendar;charset=utf-8')
}

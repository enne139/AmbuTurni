import { useSyncExternalStore } from 'react'

// Installazione della web app dal pulsante in Impostazioni. Chrome ed Edge
// (Android e computer) annunciano con `beforeinstallprompt` che l'app si può
// installare: l'evento va trattenuto e richiamato dal clic, altrimenti resta
// solo la voce nascosta nel menù del browser. Safari su iPhone non ha
// nessuna API: lì si spiega a parole come aggiungerla alla Home.

/** Evento di Chrome/Edge, non presente nei tipi DOM standard. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * - `pronta`: il browser ha dato l'evento, il pulsante apre la sua finestra.
 * - `ios`: iPhone/iPad nel browser, si installa solo da Condividi.
 * - `nessuna`: già installata, aperta come app, oppure browser che non lo
 *   permette o non lo annuncia (Firefox, la WebView dell'APK).
 */
export type StatoInstallazione = 'pronta' | 'ios' | 'nessuna'

/** iPhone/iPad; iPadOS in Safari si presenta come un Mac, lo tradisce il touch. */
export function ios(): boolean {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true
  return navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1
}

/** Web app aperta dall'icona sulla Home: navigator.standalone è il segnale storico di iOS. */
export function standalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
}

let evento: BeforeInstallPromptEvent | null = null
const ascoltatori = new Set<() => void>()
const avvisa = () => ascoltatori.forEach((f) => f())

// In ascolto appena il modulo si carica (main.tsx lo importa prima di
// React): l'evento arriva una volta sola, spesso prima che si apra
// Impostazioni, e se nessuno lo trattiene va perso.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Niente mini-barra automatica di Chrome: si installa dal pulsante.
    e.preventDefault()
    evento = e as BeforeInstallPromptEvent
    avvisa()
  })
  window.addEventListener('appinstalled', () => {
    evento = null
    avvisa()
  })
}

function statoAttuale(): StatoInstallazione {
  if (standalone()) return 'nessuna'
  if (evento) return 'pronta'
  return ios() ? 'ios' : 'nessuna'
}

// Fuori dal componente: una funzione nuova a ogni render fa ripetere a
// React l'iscrizione ogni volta.
function iscrivi(f: () => void) {
  ascoltatori.add(f)
  return () => {
    ascoltatori.delete(f)
  }
}

export function useInstallazione(): StatoInstallazione {
  return useSyncExternalStore(iscrivi, statoAttuale)
}

/** Apre la finestra di installazione del browser. Va chiamata dentro il clic. */
export async function installa(): Promise<void> {
  if (!evento) return
  const e = evento
  await e.prompt()
  await e.userChoice
  // L'evento vale una volta sola. Se l'utente ha rifiutato, il browser ne
  // manda uno nuovo più avanti e il pulsante ricompare.
  evento = null
  avvisa()
}

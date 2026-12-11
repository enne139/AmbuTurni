import type { Richiesta, Risposta, StatoDb } from './worker'
import type { Db, EsitoBlocco, Istruzione, Valore } from './tipi'

// Lato pagina del database: trasforma le chiamate in messaggi al worker e le
// risposte in Promise. Un solo worker per tutta l'app, creato al primo uso.

type InAttesa = { risolvi: (valore: unknown) => void; rifiuta: (errore: Error) => void }

let worker: Worker | null = null
let prossimoId = 1
const inAttesa = new Map<number, InAttesa>()

// Omit distribuito su ogni variante dell'unione: l'Omit normale la
// appiattirebbe e perderebbe i campi propri di ciascun tipo di richiesta.
type SenzaId<T> = T extends unknown ? Omit<T, 'id'> : never

function invia<T>(richiesta: SenzaId<Richiesta>): Promise<T> {
  if (worker === null) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (evento: MessageEvent<Risposta>) => {
      const risposta = evento.data
      const attesa = inAttesa.get(risposta.id)
      if (attesa === undefined) return
      inAttesa.delete(risposta.id)
      if (risposta.ok) attesa.risolvi(risposta.risultato)
      else attesa.rifiuta(new Error(risposta.errore))
    }
    // Worker che non parte (file non scaricato) o che muore (memoria): le
    // richieste in attesa finiscono con un errore invece di lasciare l'app
    // sul caricamento per sempre. La prossima richiesta prova un worker nuovo.
    const fallito = (messaggio: string) => {
      worker?.terminate()
      worker = null
      for (const attesa of inAttesa.values()) attesa.rifiuta(new Error(messaggio))
      inAttesa.clear()
    }
    worker.onerror = (e) => {
      e.preventDefault()
      fallito(`Il database si è fermato: ${e.message || 'errore del worker'}. Ricarica la pagina.`)
    }
    worker.onmessageerror = () => fallito('Risposta del database illeggibile. Ricarica la pagina.')
  }
  const id = prossimoId++
  return new Promise<T>((risolvi, rifiuta) => {
    inAttesa.set(id, { risolvi: risolvi as (valore: unknown) => void, rifiuta })
    worker!.postMessage({ ...richiesta, id } as Richiesta)
  })
}

/** Il database dell'app. */
export const db: Db = {
  query: <T>(sql: string, params?: Valore[]) => invia<T[]>({ tipo: 'query', sql, params }),
  exec: (sql: string, params?: Valore[]) => invia<void>({ tipo: 'exec', sql, params }),
  blocco: (istruzioni: Istruzione[], opzioni?: { tolleraErrori?: boolean }) =>
    invia<EsitoBlocco>({ tipo: 'blocco', istruzioni, tolleraErrori: opzioni?.tolleraErrori }),
}

/**
 * Apre il database (se non è già aperto) e dice come: è anche il punto in cui
 * l'avvio scopre un errore, per esempio l'app già aperta in un'altra scheda.
 */
export function statoDb(): Promise<StatoDb> {
  return invia<StatoDb>({ tipo: 'stato' })
}

/** true se in questo browser ci sono i dati della versione Flutter (stesso dominio). */
export function datiFlutterPresenti(): Promise<boolean> {
  return invia<boolean>({ tipo: 'flutterPresente' })
}

/** Sostituisce tutti i dati con quelli della versione Flutter salvati in questo browser. */
export function importaDatiFlutter(): Promise<void> {
  return invia<void>({ tipo: 'importaFlutter' })
}

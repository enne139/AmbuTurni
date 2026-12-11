/// <reference lib="webworker" />
import sqlite3InitModule, { type Database, type SAHPoolUtil } from '@sqlite.org/sqlite-wasm'
import { esisteDatabaseFlutter, leggiDatabaseFlutter } from './datiFlutter'
import { blocco, esegui, preparaDatabase, query } from './motore'
import type { Istruzione, Valore } from './tipi'

// Il database vive in questo worker: l'API sincrona di SQLite Wasm e il
// salvataggio su OPFS funzionano solo fuori dal thread principale. La pagina
// gli parla per messaggi (client.ts), uno alla volta, nell'ordine di arrivo:
// un messaggio parte solo quando il precedente ha finito, così nessuna query
// trova il database chiuso mentre l'import dalla versione Flutter lo sostituisce.

/** Messaggi che la pagina manda al worker. */
export type Richiesta =
  | { id: number; tipo: 'stato' }
  | { id: number; tipo: 'query'; sql: string; params?: Valore[] }
  | { id: number; tipo: 'exec'; sql: string; params?: Valore[] }
  | { id: number; tipo: 'blocco'; istruzioni: Istruzione[]; tolleraErrori?: boolean }
  | { id: number; tipo: 'flutterPresente' }
  | { id: number; tipo: 'importaFlutter' }

export type Risposta =
  | { id: number; ok: true; risultato: unknown }
  | { id: number; ok: false; errore: string }

/** Come è stato aperto il database, mostrato in Impostazioni. */
export interface StatoDb {
  /** false = database solo in memoria: i dati spariscono alla chiusura. */
  persistente: boolean
  /** true se a questo avvio i dati sono stati presi dalla versione Flutter. */
  importatoDaFlutter: boolean
  /** Perché l'import automatico dalla versione Flutter non è riuscito. */
  erroreImportFlutter: string | null
  versioneSqlite: string
}

const NOME_FILE = '/ambulanza_turni.db'

interface DbAperto {
  db: Database
  stato: StatoDb
  /** null se il database è solo in memoria. */
  pool: SAHPoolUtil | null
}

const testoErrore = (e: unknown) => (e instanceof Error ? e.message : String(e))
const erroreFlutter = (e: unknown) => `Non ho potuto importare il database della versione precedente: ${testoErrore(e)}.`

async function apri(): Promise<DbAperto> {
  const sqlite3 = await sqlite3InitModule()
  const versioneSqlite = sqlite3.version.libVersion
  if (!('storage' in navigator) || typeof navigator.storage.getDirectory !== 'function') {
    // Browser senza OPFS (molto vecchi): l'app si apre lo stesso, e la
    // pagina avvisa che i dati non restano.
    const db = new sqlite3.oo1.DB(':memory:', 'c')
    preparaDatabase(db)
    return { db, pool: null, stato: { persistente: false, versioneSqlite, importatoDaFlutter: false, erroreImportFlutter: null } }
  }
  // VFS "opfs-sahpool" e non "opfs": non richiede gli header COOP/COEP
  // (cross-origin isolation), che romperebbero le mappe e le altre risorse
  // esterne. Il prezzo è che un solo worker alla volta può tenere il pool:
  // con l'app aperta in due schede la seconda fallisce qui, e la pagina lo
  // dice invece di aprire un database vuoto in memoria.
  // Dopo una ricarica il worker della pagina di prima può tenere i file
  // ancora per un attimo: si riprova per qualche secondo prima di arrendersi
  // (è il rimedio suggerito dalla documentazione di SQLite Wasm).
  let pool
  const pause = [0, 150, 300, 600, 1000, 1500, 2000]
  // forceReinitIfPreviouslyFailed esiste nella libreria ma manca dai suoi tipi.
  const opzioni = { name: 'ambuturni', preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }
  for (let i = 0; ; i++) {
    try {
      await new Promise((r) => setTimeout(r, pause[i]))
      pool = await sqlite3.installOpfsSAHPoolVfs(opzioni)
      break
    } catch (e) {
      if (i < pause.length - 1) continue
      throw new Error(
        "Non riesco ad aprire i dati: forse AmbuTurni è già aperta in un'altra scheda o finestra. Chiudila e ricarica.",
        { cause: e },
      )
    }
  }
  // Primo avvio in questo browser (il file non c'è ancora): se la versione
  // Flutter ha lasciato i suoi dati in IndexedDB si parte da quelli, non da un
  // database vuoto. Chi ha già usato questa versione non passa di qui: per lui
  // c'è il pulsante in Impostazioni, che chiede conferma prima di sostituire.
  let importatoDaFlutter = false
  let erroreImportFlutter: string | null = null
  if (!pool.getFileNames().includes(NOME_FILE)) {
    try {
      const dati = await leggiDatabaseFlutter()
      if (dati !== null) {
        await pool.importDb(NOME_FILE, dati)
        importatoDaFlutter = true
      }
    } catch (e) {
      erroreImportFlutter = erroreFlutter(e)
      // Una copia interrotta a metà (per esempio memoria piena) può lasciare
      // il file: al prossimo avvio sembrerebbe un database già usato e
      // l'import non si riproverebbe più. Senza file, si riparte da vuoto
      // adesso e si riprova al prossimo avvio.
      try {
        pool.unlink(NOME_FILE)
      } catch {
        // Il file non c'era.
      }
    }
  }
  let db = new pool.OpfsSAHPoolDb(NOME_FILE)
  try {
    preparaDatabase(db)
  } catch (e) {
    if (!importatoDaFlutter) throw e
    // Il file copiato non si apre: si riparte da un database vuoto, come se
    // non ci fosse niente da importare, e la pagina lo dice.
    db.close()
    pool.unlink(NOME_FILE)
    db = new pool.OpfsSAHPoolDb(NOME_FILE)
    preparaDatabase(db)
    importatoDaFlutter = false
    erroreImportFlutter = erroreFlutter(e)
  }
  return { db, pool, stato: { persistente: true, versioneSqlite, importatoDaFlutter, erroreImportFlutter } }
}

/**
 * Sostituisce tutti i dati con quelli della versione Flutter (pulsante in
 * Impostazioni, dopo la conferma). Se il file nuovo non si apre, rimette
 * quello di prima.
 */
async function importaDaFlutter(aperto: DbAperto): Promise<void> {
  const { pool } = aperto
  if (pool === null) throw new Error('Questo browser non può salvare i dati: importa un backup.')
  let dati: Uint8Array | null
  try {
    dati = await leggiDatabaseFlutter()
  } catch (e) {
    throw new Error(erroreFlutter(e), { cause: e })
  }
  if (dati === null) throw new Error('In questo browser non ci sono dati della versione precedente.')
  const prima = pool.exportFile(NOME_FILE)
  aperto.db.close()
  try {
    await pool.importDb(NOME_FILE, dati)
    aperto.db = new pool.OpfsSAHPoolDb(NOME_FILE)
    preparaDatabase(aperto.db)
  } catch (e) {
    // Si rimettono i dati di prima. Se fallisce anche questo (per esempio
    // memoria piena) il messaggio lo dice, invece di promettere dati che non
    // ci sono: l'app va ricaricata, e la copia di prima resta in `prima`
    // solo fino ad allora.
    try {
      aperto.db.close()
      await pool.importDb(NOME_FILE, prima)
      aperto.db = new pool.OpfsSAHPoolDb(NOME_FILE)
      preparaDatabase(aperto.db)
    } catch (e2) {
      throw new Error(
        `${erroreFlutter(e)} Non sono riuscito nemmeno a rimettere i dati di prima (${testoErrore(e2)}): ricarica la pagina e, se mancano, importa un backup.`,
        { cause: e2 },
      )
    }
    throw new Error(`${erroreFlutter(e)} Restano i dati di prima.`, { cause: e })
  }
}

const pronto = apri()
let coda: Promise<void> = Promise.resolve()

self.onmessage = (evento: MessageEvent<Richiesta>) => {
  // Il catch tiene viva la coda: una promessa rifiutata qui fermerebbe per
  // sempre tutti i messaggi successivi, senza errori visibili.
  coda = coda.then(() => rispondi(evento.data)).catch((e: unknown) => console.error('[db] messaggio non gestito:', e))
}

async function rispondi(richiesta: Richiesta): Promise<void> {
  let risposta: Risposta
  try {
    const aperto = await pronto
    const { db } = aperto
    let risultato: unknown
    switch (richiesta.tipo) {
      case 'stato':
        risultato = aperto.stato
        break
      case 'flutterPresente':
        risultato = await esisteDatabaseFlutter()
        break
      case 'importaFlutter':
        await importaDaFlutter(aperto)
        break
      case 'query':
        risultato = query(db, richiesta.sql, richiesta.params)
        break
      case 'exec':
        esegui(db, richiesta.sql, richiesta.params)
        break
      case 'blocco':
        risultato = blocco(db, richiesta.istruzioni, richiesta.tolleraErrori)
        break
    }
    risposta = { id: richiesta.id, ok: true, risultato }
  } catch (e) {
    risposta = { id: richiesta.id, ok: false, errore: testoErrore(e) }
  }
  try {
    self.postMessage(risposta)
  } catch (e) {
    // Un risultato che non si può copiare nel messaggio (DataCloneError):
    // la pagina riceve almeno l'errore, invece di aspettare per sempre.
    self.postMessage({ id: richiesta.id, ok: false, errore: testoErrore(e) } satisfies Risposta)
  }
}

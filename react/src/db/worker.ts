/// <reference lib="webworker" />
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm'
import { blocco, esegui, preparaDatabase, query } from './motore'
import type { Istruzione, Valore } from './tipi'

// Il database vive in questo worker: l'API sincrona di SQLite Wasm e il
// salvataggio su OPFS funzionano solo fuori dal thread principale. La pagina
// gli parla per messaggi (client.ts), uno alla volta, nell'ordine di arrivo.

/** Messaggi che la pagina manda al worker. */
export type Richiesta =
  | { id: number; tipo: 'stato' }
  | { id: number; tipo: 'query'; sql: string; params?: Valore[] }
  | { id: number; tipo: 'exec'; sql: string; params?: Valore[] }
  | { id: number; tipo: 'blocco'; istruzioni: Istruzione[]; tolleraErrori?: boolean }

export type Risposta =
  | { id: number; ok: true; risultato: unknown }
  | { id: number; ok: false; errore: string }

/** Come è stato aperto il database, mostrato in Impostazioni. */
export interface StatoDb {
  /** false = database solo in memoria: i dati spariscono alla chiusura. */
  persistente: boolean
  versioneSqlite: string
}

const NOME_FILE = '/ambulanza_turni.db'

async function apri(): Promise<{ db: Database; stato: StatoDb }> {
  const sqlite3 = await sqlite3InitModule()
  const versioneSqlite = sqlite3.version.libVersion
  if (!('storage' in navigator) || typeof navigator.storage.getDirectory !== 'function') {
    // Browser senza OPFS (molto vecchi): l'app si apre lo stesso, e la
    // pagina avvisa che i dati non restano.
    const db = new sqlite3.oo1.DB(':memory:', 'c')
    preparaDatabase(db)
    return { db, stato: { persistente: false, versioneSqlite } }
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
  const db = new pool.OpfsSAHPoolDb(NOME_FILE)
  preparaDatabase(db)
  return { db, stato: { persistente: true, versioneSqlite } }
}

const pronto = apri()

self.onmessage = async (evento: MessageEvent<Richiesta>) => {
  const richiesta = evento.data
  let risposta: Risposta
  try {
    const { db, stato } = await pronto
    let risultato: unknown
    switch (richiesta.tipo) {
      case 'stato':
        risultato = stato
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
    risposta = { id: richiesta.id, ok: false, errore: e instanceof Error ? e.message : String(e) }
  }
  self.postMessage(risposta)
}

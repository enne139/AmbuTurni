import type { Database } from '@sqlite.org/sqlite-wasm'
import { CAMPI_SERVIZIO_INIZIALI, MIGRAZIONI, SCHEMA_V20, VERSIONE_DB } from './schema'
import type { EsitoBlocco, Istruzione, Riga, Valore } from './tipi'

// Parte sincrona del database, sopra l'API oo1 di SQLite Wasm. Gira dentro il
// worker nell'app e direttamente in Node nei test: per questo non sa niente di
// messaggi né di OPFS.

/**
 * Porta un database appena aperto alla versione corrente: schema completo se
 * è nuovo, altrimenti le migrazioni mancanti, ognuna nella sua transazione.
 * Accende anche le foreign key, che in SQLite valgono per connessione.
 */
export function preparaDatabase(db: Database): void {
  db.exec('PRAGMA foreign_keys = ON')
  const versione = Number(db.selectValue('PRAGMA user_version') ?? 0)
  if (versione === 0) {
    db.transaction(() => {
      db.exec(SCHEMA_V20)
      inserisciCampiIniziali(db)
      db.exec(`PRAGMA user_version = ${VERSIONE_DB}`)
    })
    return
  }
  if (versione > VERSIONE_DB) {
    // Database scritto da una versione più nuova dell'app (per esempio dopo
    // un ritorno a una release precedente): meglio fermarsi che scriverci
    // sopra con uno schema che non si conosce.
    throw new Error(
      `Il database è della versione ${versione}, questa app arriva alla ${VERSIONE_DB}. Aggiorna l'app.`,
    )
  }
  for (let v = versione + 1; v <= VERSIONE_DB; v++) {
    const sql = MIGRAZIONI[v]
    if (sql === undefined) throw new Error(`Manca la migrazione alla versione ${v}.`)
    db.transaction(() => {
      db.exec(sql)
      db.exec(`PRAGMA user_version = ${v}`)
    })
  }
}

/** Inserisce i campi iniziali dei servizi, solo se la tabella è vuota. */
function inserisciCampiIniziali(db: Database): void {
  const n = Number(db.selectValue('SELECT COUNT(*) FROM campi_servizio') ?? 0)
  if (n > 0) return
  const adesso = new Date().toISOString()
  CAMPI_SERVIZIO_INIZIALI.forEach((campo, i) => {
    db.exec({
      sql: `INSERT INTO campi_servizio (id, nome, tipo, opzioni, visibile, ordine, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
      bind: [campo.id, campo.nome, campo.tipo, JSON.stringify(campo.opzioni), i, adesso, adesso],
    })
  })
}

export function query(db: Database, sql: string, params: Valore[] = []): Riga[] {
  return db.selectObjects(sql, params) as Riga[]
}

export function esegui(db: Database, sql: string, params: Valore[] = []): void {
  db.exec({ sql, bind: params.length > 0 ? params : undefined })
}

/** Vedi Db.blocco in tipi.ts. */
export function blocco(db: Database, istruzioni: Istruzione[], tolleraErrori = false): EsitoBlocco {
  const errori: string[] = []
  db.transaction(() => {
    for (const { sql, params } of istruzioni) {
      try {
        esegui(db, sql, params)
      } catch (e) {
        if (!tolleraErrori) throw e
        // In SQLite un'istruzione che fallisce annulla solo se stessa: la
        // transazione resta aperta e le righe già scritte restano.
        errori.push(e instanceof Error ? e.message : String(e))
      }
    }
  })
  return { errori }
}

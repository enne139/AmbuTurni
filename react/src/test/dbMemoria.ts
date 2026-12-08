import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { blocco, esegui, preparaDatabase, query } from '../db/motore'
import type { Db } from '../db/tipi'

// Database in memoria per i test in Node: stesso motore del worker, senza
// worker né OPFS (SQLite Wasm in Node supporta solo database in memoria).

const sqlite3 = await sqlite3InitModule()

export function dbInMemoria(): Db {
  const db = new sqlite3.oo1.DB(':memory:', 'c')
  preparaDatabase(db)
  return {
    query: async <T>(sql: string, params?: Parameters<typeof query>[2]) => query(db, sql, params) as T[],
    exec: async (sql, params) => esegui(db, sql, params),
    blocco: async (istruzioni, opzioni) => blocco(db, istruzioni, opzioni?.tolleraErrori),
  }
}

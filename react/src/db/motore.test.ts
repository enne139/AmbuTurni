import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { describe, expect, it } from 'vitest'
import { preparaDatabase } from './motore'
import { VERSIONE_SCHEMA_BASE } from './schema'

// Percorsi di preparaDatabase con una migrazione finta: oggi MIGRAZIONI è
// vuoto, ma la prima vera (v21) deve girare anche su un database nuovo.

const sqlite3 = await sqlite3InitModule()
const versione = (db: InstanceType<typeof sqlite3.oo1.DB>) => Number(db.selectValue('PRAGMA user_version'))
const haTabella = (db: InstanceType<typeof sqlite3.oo1.DB>, nome: string) =>
  db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?", [nome]) === 1
const v21 = { [VERSIONE_SCHEMA_BASE + 1]: 'CREATE TABLE prova_v21 (id TEXT PRIMARY KEY)' }

describe('preparaDatabase', () => {
  it('su un database nuovo crea lo schema e poi fa girare le migrazioni', () => {
    const db = new sqlite3.oo1.DB(':memory:', 'c')
    preparaDatabase(db, v21, VERSIONE_SCHEMA_BASE + 1)
    expect(versione(db)).toBe(VERSIONE_SCHEMA_BASE + 1)
    expect(haTabella(db, 'turni')).toBe(true)
    expect(haTabella(db, 'prova_v21')).toBe(true)
  })

  it('porta un database v20 esistente alla versione nuova', () => {
    const db = new sqlite3.oo1.DB(':memory:', 'c')
    preparaDatabase(db)
    expect(versione(db)).toBe(VERSIONE_SCHEMA_BASE)
    preparaDatabase(db, v21, VERSIONE_SCHEMA_BASE + 1)
    expect(versione(db)).toBe(VERSIONE_SCHEMA_BASE + 1)
    expect(haTabella(db, 'prova_v21')).toBe(true)
  })

  it('si ferma se manca una migrazione o se il database è più nuovo', () => {
    const db = new sqlite3.oo1.DB(':memory:', 'c')
    expect(() => preparaDatabase(db, {}, VERSIONE_SCHEMA_BASE + 1)).toThrow('Manca la migrazione')
    const nuovo = new sqlite3.oo1.DB(':memory:', 'c')
    nuovo.exec(`PRAGMA user_version = ${VERSIONE_SCHEMA_BASE + 5}`)
    expect(() => preparaDatabase(nuovo)).toThrow('Aggiorna')
  })
})

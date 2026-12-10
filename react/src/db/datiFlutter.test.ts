import { describe, expect, it } from 'vitest'
import { controllaDatabase, ricomponiFile } from './datiFlutter'
import { VERSIONE_DB } from './schema'

/** Intestazione SQLite minima (100 byte) con la versione dello schema all'offset 60. */
function intestazione(versione: number, testo = 'SQLite format 3\0'): Uint8Array {
  const dati = new Uint8Array(4096)
  dati.set([...testo].map((c) => c.charCodeAt(0)))
  new DataView(dati.buffer).setUint32(60, versione)
  return dati
}

describe('ricomponiFile', () => {
  it('rimette i pezzi da 4096 byte al loro posto e taglia l’ultimo alla lunghezza del file', () => {
    const a = new Uint8Array(4096).fill(1)
    const b = new Uint8Array(4096).fill(2)
    // In ordine sparso, come possono arrivare; l'ultimo pezzo è pieno ma il file finisce prima.
    const file = ricomponiFile(4096 + 10, [
      { offset: 4096, dati: b.buffer },
      { offset: 0, dati: a },
    ])
    expect(file.length).toBe(4106)
    expect(file[0]).toBe(1)
    expect(file[4095]).toBe(1)
    expect(file[4096]).toBe(2)
    expect(file[4105]).toBe(2)
  })
  it('salta i pezzi oltre la fine del file', () => {
    const file = ricomponiFile(4096, [
      { offset: 0, dati: new Uint8Array(4096).fill(3) },
      { offset: 4096, dati: new Uint8Array(4096).fill(9) },
    ])
    expect(file.length).toBe(4096)
    expect(file.every((v) => v === 3)).toBe(true)
  })
})

describe('controllaDatabase', () => {
  it('accetta un database con lo schema di questa versione', () => {
    expect(() => controllaDatabase(intestazione(VERSIONE_DB))).not.toThrow()
  })
  it('rifiuta un file che non è SQLite', () => {
    expect(() => controllaDatabase(intestazione(20, 'non sono sqlite!'))).toThrow('non è un database SQLite')
    expect(() => controllaDatabase(new Uint8Array(10))).toThrow('non è un database SQLite')
  })
  it('rifiuta uno schema più vecchio della v20 o più nuovo di questa app', () => {
    expect(() => controllaDatabase(intestazione(19))).toThrow('schema v19')
    expect(() => controllaDatabase(intestazione(VERSIONE_DB + 1))).toThrow(`questa app arriva alla v${VERSIONE_DB}`)
  })
})

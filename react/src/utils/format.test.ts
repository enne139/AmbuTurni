import { describe, expect, it } from 'vitest'
import { daIso, formatData, formatOre, oreDaOrario } from './format'

describe('formatData', () => {
  it('scrive GG/MM/AAAA e lascia com’è ciò che non è una data', () => {
    expect(formatData('2026-12-08')).toBe('08/12/2026')
    expect(formatData(null)).toBe('—')
    expect(formatData('ieri')).toBe('ieri')
  })
})

describe('formatOre', () => {
  it('scrive ore e minuti come la versione Flutter', () => {
    expect(formatOre(8)).toBe('8h')
    expect(formatOre(8.5)).toBe('8h 30m')
    expect(formatOre(0.25)).toBe('0h 15m')
    expect(formatOre(7.999)).toBe('8h')
    expect(formatOre(null)).toBe('—')
  })
})

describe('oreDaOrario', () => {
  it('durata dall\'orario, anche coi formati del foglio', () => {
    expect(oreDaOrario('18:30 - 23:30')).toBe(5)
    expect(oreDaOrario('8.30-14:00')).toBe(5.5)
    expect(oreDaOrario('8 - 14')).toBe(6)
    expect(oreDaOrario('11:15 – 16:00')).toBe(4.75)
  })
  it('a cavallo di mezzanotte il giorno dopo; inizio uguale alla fine vale 24 ore', () => {
    expect(oreDaOrario('23:30 - 7:00')).toBe(7.5)
    expect(oreDaOrario('20:00 - 06:00')).toBe(10)
    expect(oreDaOrario('17:00-0:00')).toBe(7)
    expect(oreDaOrario('8:00 - 8:00')).toBe(24)
  })
  it('null senza un intervallo riconoscibile', () => {
    expect(oreDaOrario('')).toBeNull()
    expect(oreDaOrario(null)).toBeNull()
    expect(oreDaOrario('mattina')).toBeNull()
    expect(oreDaOrario('25:00 - 26:00')).toBeNull()
    expect(oreDaOrario('8:75 - 9:00')).toBeNull()
    // Minuti a una cifra: prima leggeva "3 - 23:30" e dava 20,5 ore.
    expect(oreDaOrario('18:3 - 23:30')).toBeNull()
    expect(oreDaOrario('18:30 - 23:300')).toBeNull()
    expect(oreDaOrario('Turno 8 - 14')).toBe(6)
  })
})

describe('daIso', () => {
  it('solo date vere', () => {
    expect(daIso('2026-02-28')).toEqual(new Date(2026, 1, 28))
    expect(daIso('2028-02-29')).toEqual(new Date(2028, 1, 29))
    expect(daIso('2026-02-31')).toBeNull()
    expect(daIso('2026-13-01')).toBeNull()
    expect(daIso('2026-02-28T10:00')).toBeNull()
    expect(daIso(null)).toBeNull()
  })
})

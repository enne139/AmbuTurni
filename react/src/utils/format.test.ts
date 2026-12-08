import { describe, expect, it } from 'vitest'
import { formatData, formatOre } from './format'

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

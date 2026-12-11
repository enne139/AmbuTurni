import { getContrastRatio } from '@mui/material/styles'
import { describe, expect, it } from 'vitest'
import { coloreDaHex, coloreLeggibile, creaTema } from './tema'

describe('colori', () => {
  it('coloreDaHex: RGB con o senza #, ARGB di Flutter in RGBA, il resto null', () => {
    expect(coloreDaHex('#e94560')).toBe('#e94560')
    expect(coloreDaHex('E94560')).toBe('#E94560')
    expect(coloreDaHex('#FF1E88E5')).toBe('#1E88E5FF')
    expect(coloreDaHex('#80000000')).toBe('#00000080')
    expect(coloreDaHex('rosso')).toBeNull()
    expect(coloreDaHex('#12345')).toBeNull()
    expect(coloreDaHex(null)).toBeNull()
  })
  it('coloreLeggibile arriva a 4,5:1 sulle card in tutti e due i temi', () => {
    for (const scuro of [false, true]) {
      const t = creaTema(scuro)
      for (const c of ['#FFEB3B', '#4CAF50', '#424242', '#2196F3', '#e94560']) {
        expect(getContrastRatio(coloreLeggibile(c, t), t.palette.background.paper)).toBeGreaterThanOrEqual(4.5)
      }
      expect(getContrastRatio(t.palette.primary.main, t.palette.background.paper)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

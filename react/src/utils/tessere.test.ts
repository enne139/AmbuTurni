import { describe, expect, it } from 'vitest'
import { etichettaTipoTessera, misuraNitida, tipoDaFormato, valoreValidoPerTipo } from './tessere'

// Stessi casi di test/utils/tessere_tipi_test.dart della versione Flutter.

describe('tessere', () => {
  it('valori per tipo', () => {
    expect(valoreValidoPerTipo('ean13', '400638133393')).toBe(true)
    expect(valoreValidoPerTipo('ean13', '4006381333931')).toBe(true)
    expect(valoreValidoPerTipo('ean13', '40063813339')).toBe(false)
    expect(valoreValidoPerTipo('ean13', '40063813339a')).toBe(false)
    expect(valoreValidoPerTipo('ean8', '9638507')).toBe(true)
    expect(valoreValidoPerTipo('code128', 'ABC-123')).toBe(true)
    expect(valoreValidoPerTipo('qr', '')).toBe(false)
    expect(valoreValidoPerTipo('boh', 'x')).toBe(false)
  })
  it('etichette e formati letti', () => {
    expect(etichettaTipoTessera('ean8')).toBe('EAN-8')
    expect(etichettaTipoTessera('nuovo')).toBe('nuovo')
    expect(tipoDaFormato('code_39')).toBe('code128')
    expect(tipoDaFormato('qr_code')).toBe('qr')
    expect(tipoDaFormato('pdf417')).toBeNull()
  })
})

describe('misuraNitida', () => {
  it('ogni modulo occupa un numero intero di pixel veri', () => {
    // 150 moduli in 358 px CSS su uno schermo a 3x: 1074 pixel veri, 7 per modulo.
    expect(misuraNitida(150, 358, 3)).toEqual({ css: 350, pixelPerModulo: 7 })
    // Schermo a 2,625x (molti Android): 7 pixel veri per modulo, misura CSS frazionaria ma esatta in pixel veri.
    const m = misuraNitida(100, 300, 2.625)
    expect(m.pixelPerModulo).toBe(7)
    expect(m.css * 2.625).toBeCloseTo(700)
  })
  it('se non ci sta nemmeno a un pixel per modulo lo dice con 0', () => {
    expect(misuraNitida(500, 100, 2)).toEqual({ css: 250, pixelPerModulo: 0 })
  })
})


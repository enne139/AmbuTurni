import { describe, expect, it } from 'vitest'
import { etichettaTipoTessera, tipoDaFormato, valoreValidoPerTipo } from './tessere'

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

import { describe, expect, it } from 'vitest'
import {
  convertiDa,
  etichetta,
  formatNumeroCampo,
  parseNumeroCampo,
  pulisci,
  stessoValoreCampo,
  TIPO,
  valorePerso,
  type CampoServizio,
} from './campi'

const campo = (tipo: string, opzioni: { id: string; nome: string }[] = []): CampoServizio => ({
  id: 'c',
  nome: 'Campo',
  tipo,
  opzioni,
  visibile: true,
  ordine: 0,
})
const elenco = [
  { id: 'a', nome: 'Alfa' },
  { id: 'b', nome: 'Beta' },
]

describe('pulisci', () => {
  it('tiene solo i valori ancora validi', () => {
    expect(pulisci(campo(TIPO.tendina, elenco), 'a')).toBe('a')
    expect(pulisci(campo(TIPO.tendina, elenco), 'z')).toBeNull()
    expect(pulisci(campo(TIPO.combo, elenco), ['b', 'z', 'b', 'a'])).toEqual(['b', 'a'])
    expect(pulisci(campo(TIPO.orario), '24:00')).toBeNull()
    expect(pulisci(campo(TIPO.orario), '07:05')).toBe('07:05')
    expect(pulisci(campo(TIPO.tabellaOrari, elenco), { b: '10:00', a: 'x', z: '11:00' })).toEqual({ b: '10:00' })
    expect(pulisci(campo(TIPO.sessoEta, [{ id: 'f', nome: 'F' }]), { sesso: 'm', eta: 40 })).toEqual({ eta: 40 })
    expect(pulisci(campo(TIPO.testo), '')).toBeNull()
  })
})

describe('convertiDa', () => {
  it('da tendina a combo fa una lista di uno, da combo a tendina tiene il primo valido', () => {
    const tendina = campo(TIPO.tendina, elenco)
    const combo = campo(TIPO.combo, elenco)
    expect(convertiDa(combo, tendina, 'b')).toEqual(['b'])
    expect(convertiDa(tendina, combo, ['z', 'b', 'a'])).toBe('b')
  })
})

describe('etichetta', () => {
  it('scrive i valori come la versione Flutter', () => {
    expect(etichetta(campo(TIPO.sessoEta, [{ id: 'f', nome: 'F' }]), { sesso: 'f', eta: 45 })).toBe('F · 45 anni')
    expect(etichetta(campo(TIPO.combo, elenco), ['b', 'a'])).toBe('Alfa, Beta')
    expect(etichetta(campo(TIPO.tabellaOrari, elenco), { b: '14:42', a: '14:30' })).toBe('Alfa 14:30, Beta 14:42')
    expect(etichetta(campo(TIPO.numero), 37.5)).toBe('37,5')
  })
})

describe('valorePerso e stessoValoreCampo', () => {
  it('riconosce le perdite e le uguaglianze', () => {
    expect(valorePerso(['a', 'b'], 'a')).toBe(true)
    expect(valorePerso(['a'], 'a')).toBe(false)
    expect(valorePerso({ sesso: 'f', eta: 3 }, { eta: 3 })).toBe(true)
    expect(valorePerso(null, null)).toBe(false)
    expect(stessoValoreCampo({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
    expect(stessoValoreCampo(['a', 'b'], ['b', 'a'])).toBe(false)
  })
})

describe('numeri', () => {
  it('legge virgola e punto, rifiuta il resto', () => {
    expect(parseNumeroCampo(' 37,5 ')).toBe(37.5)
    expect(parseNumeroCampo('12abc')).toBeNull()
    expect(parseNumeroCampo('')).toBeNull()
    expect(formatNumeroCampo(45)).toBe('45')
  })
})

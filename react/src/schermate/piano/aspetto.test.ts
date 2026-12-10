import { describe, expect, it } from 'vitest'
import type { SlotPiano } from '../../piano/pianoMensile'
import { COLORE_ALTRO, COLORI_PAROLA, colorePerSlot, etichettaCentralino, etichettaEvento, indiceParola, prioritaBlocco, titoloBlocco, titoloSlot } from './aspetto'

// Titoli, eventi e colori del Piano turni: il testo è quello del foglio,
// i colori vengono dalla parola che il foglio scrive.

const slot = (parziale: Partial<SlotPiano>): SlotPiano => ({
  giorno: 9,
  blocco: 1,
  macro: 'H24',
  ruolo: 'autista',
  titolare: '',
  sostituti: '',
  orario: '',
  note: '',
  descrizione: '',
  ...parziale,
})

describe('testo del foglio', () => {
  it('titolo ed evento come nel foglio', () => {
    const sera = slot({ descrizione: 'SERA' })
    expect([titoloBlocco([sera]), titoloSlot(sera), etichettaEvento(sera)]).toEqual(['H24 · SERA', 'H24 · SERA', 'SERA'])
    const cvb = slot({ descrizione: 'CVB', orario: '20:00 - 06:00' })
    expect([titoloBlocco([cvb]), etichettaEvento(cvb)]).toEqual(['H24 · CVB', 'CVB'])
    const vuoto = slot({})
    expect([titoloBlocco([vuoto]), etichettaEvento(vuoto)]).toEqual(['H24', 'altro'])
  })
  it('blocco senza titolo: "Senza titolo", grigio', () => {
    const s = slot({ macro: '' })
    expect([titoloBlocco([s]), titoloSlot(s), etichettaEvento(s), colorePerSlot(s)]).toEqual(['Senza titolo', 'Senza titolo', 'altro', COLORE_ALTRO])
  })
  it('centralino: il turno di colonna B, o "Centralino"', () => {
    const mattina = slot({ ruolo: 'centralino', descrizione: 'MATTINA' })
    expect([titoloSlot(mattina), etichettaCentralino(mattina), etichettaEvento(mattina)]).toEqual(['Centralino · MATTINA', 'MATTINA', 'centralino'])
    const senza = slot({ ruolo: 'centralino' })
    expect([titoloSlot(senza), etichettaCentralino(senza)]).toEqual(['Centralino', 'Centralino'])
  })
})

describe('colori e ordine dalla parola', () => {
  it('SERA verde, NOTTE blu, il resto grigio', () => {
    expect(colorePerSlot(slot({ descrizione: 'SERA' }))).toBe(COLORI_PAROLA.sera)
    expect(colorePerSlot(slot({ descrizione: 'NOTTE' }))).toBe(COLORI_PAROLA.notte)
    expect(colorePerSlot(slot({ descrizione: 'CVB' }))).toBe(COLORE_ALTRO)
    expect(colorePerSlot(slot({}))).toBe(COLORE_ALTRO)
  })
  it('un H24 con un\'altra parola va dopo la notte; centralino di giorno dalla colonna B', () => {
    const notte = [slot({ descrizione: 'NOTTE' })]
    const cvb = [slot({ descrizione: 'CVB' })]
    expect(prioritaBlocco(cvb)).toBe(prioritaBlocco(notte))
    expect(indiceParola(cvb[0])).toBeGreaterThan(indiceParola(notte[0]))
    const diurno = [slot({ ruolo: 'centralino', descrizione: 'MATTINA' }), slot({ ruolo: 'centralino', descrizione: 'POMERIGGIO' })]
    expect(prioritaBlocco(diurno)).toBe(2)
    expect(prioritaBlocco([slot({ ruolo: 'centralino', descrizione: 'SERA' })])).toBe(7)
  })
})

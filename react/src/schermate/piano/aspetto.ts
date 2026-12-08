import type { FasciaPiano, SlotPiano } from '../../piano/pianoMensile'
import { ETICHETTA_FASCIA } from '../../piano/pianoMensile'

// Colori e titoli condivisi da calendario e ricerca del Piano turni, gli
// stessi della versione Flutter.

export const COLORI_FASCIA: Record<FasciaPiano, string> = {
  mattina: '#FFEB3B',
  pomeriggio: '#FF9800',
  sera: '#4CAF50',
  notte: '#2196F3',
}
export const COLORE_ASSISTENZA = '#BA68C8'
/** Segnalino "sei di turno": un colore che non è di nessuna fascia. */
export const COLORE_NOME_CERCATO = '#26C6DA'

export const colorePerSlot = (s: SlotPiano) => (s.macro === 'ASSISTENZA' || s.macro === 'GETTONE' ? COLORE_ASSISTENZA : COLORI_FASCIA[s.fascia])

/** Descrizione breve di uno slot, nella forma dei titoli delle card del giorno. */
export function titoloSlot(s: SlotPiano): string {
  if (s.ruolo === 'centralino') return `Centralino · ${ETICHETTA_FASCIA[s.fascia]}`
  if (s.macro === 'ASSISTENZA') return 'Assistenza'
  if (s.macro === 'GETTONE') return 'Gettone'
  return `${s.macro} · ${ETICHETTA_FASCIA[s.fascia]}`
}

export function titoloBlocco(gruppo: SlotPiano[]): string {
  const primo = gruppo[0]
  if (primo.ruolo === 'centralino') return 'Centralino'
  if (primo.macro === 'ASSISTENZA') return 'Assistenza'
  if (primo.macro === 'GETTONE') return 'Gettone'
  return `${primo.macro} · ${ETICHETTA_FASCIA[primo.fascia]}`
}

/**
 * Parola fra parentesi nel titolo dell'evento ("CVS (sera)"), il formato
 * scelto dall'utente. Il centralino si controlla prima della macro: il
 * parser gli dà H24, e senza il controllo prenderebbe la fascia.
 */
export function etichettaEvento(s: SlotPiano): string {
  if (s.ruolo === 'centralino') return 'centralino'
  if (s.macro === 'GETTONE') return 'gettone'
  if (s.macro === 'ASSISTENZA') return 'assistenza'
  if (s.macro === 'H12' || s.macro === 'H24') return ETICHETTA_FASCIA[s.fascia].toLowerCase()
  return 'altro'
}

/**
 * Posizione della card nel dettaglio del giorno, nella sequenza voluta
 * dall'utente: H24 mattina e pomeriggio, centralino di giorno, H12 mattina
 * e pomeriggio, H24 sera e notte, centralino di sera, H12 di sera,
 * assistenze, gettoni, altro.
 */
export function prioritaBlocco(gruppo: SlotPiano[]): number {
  const primo = gruppo[0]
  if (primo.ruolo === 'centralino') return gruppo.some((s) => s.fascia === 'mattina' || s.fascia === 'pomeriggio') ? 2 : 7
  if (primo.macro === 'H24') return { mattina: 0, pomeriggio: 1, sera: 5, notte: 6 }[primo.fascia]
  // Un H12 di sera o di notte resta un equipaggio di emergenza: subito dopo
  // il centralino serale, prima di assistenze e gettoni.
  if (primo.macro === 'H12') return { mattina: 3, pomeriggio: 4, sera: 8, notte: 8 }[primo.fascia]
  if (primo.macro === 'ASSISTENZA') return 9
  if (primo.macro === 'GETTONE') return 10
  return 11
}

export const ora = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

import { senzaTitolo, type SlotPiano } from '../../piano/pianoMensile'

// Colori e titoli condivisi da calendario e ricerca del Piano turni, gli
// stessi della versione Flutter.

/**
 * Parola del foglio che dà colore e posto in sequenza a un turno. Il parser
 * non ha fasce (tiene solo il testo del foglio): è la schermata che
 * riconosce SERA, NOTTE... per colorare. Il testo mostrato resta quello del
 * foglio.
 */
export type Parola = 'mattina' | 'pomeriggio' | 'sera' | 'notte'
/** Nell'ordine della giornata: decide anche l'ordine delle card a parità di priorità. */
export const PAROLE: Parola[] = ['mattina', 'pomeriggio', 'sera', 'notte']
export const ETICHETTA_PAROLA: Record<Parola, string> = { mattina: 'Mattina', pomeriggio: 'Pomeriggio', sera: 'Sera', notte: 'Notte' }

/**
 * La parola scritta nel foglio per il turno, null se non è una delle quattro
 * (per esempio "CVB"). Basta l'inizio: nei fogli compaiono "MATT",
 * "POMERIGGIO ", "TURNO POMERIGGIO"...
 */
export function parola(s: SlotPiano): Parola | null {
  const t = s.descrizione.toUpperCase()
  if (t.includes('MATT')) return 'mattina'
  if (t.includes('POM')) return 'pomeriggio'
  if (t.includes('SER')) return 'sera'
  if (t.includes('NOT')) return 'notte'
  return null
}

export const COLORI_PAROLA: Record<Parola, string> = {
  mattina: '#FFEB3B',
  pomeriggio: '#FF9800',
  sera: '#4CAF50',
  notte: '#2196F3',
}
/** Grigio per i turni con un'altra parola nel foglio (per esempio "CVB"): un colore di sera o notte direbbe il falso. */
export const COLORE_ALTRO = '#9E9E9E'
export const COLORE_ASSISTENZA = '#BA68C8'
/** Segnalino "sei di turno": un colore che non è di nessuna fascia. */
export const COLORE_NOME_CERCATO = '#26C6DA'

export const colorePerSlot = (s: SlotPiano) => {
  if (s.macro === 'ASSISTENZA' || s.macro === 'GETTONE') return COLORE_ASSISTENZA
  const p = parola(s)
  return p ? COLORI_PAROLA[p] : COLORE_ALTRO
}

/** "H24 · SERA", "H24 · CVB": il testo com'è scritto nel foglio, o solo "H24" se il foglio non scrive niente. */
const conTurno = (prefisso: string, s: SlotPiano) => (s.descrizione ? `${prefisso} · ${s.descrizione}` : prefisso)

/** Etichetta di riga del centralino: il turno di colonna B ("MATTINA"), o "Centralino" se non c'è. */
export const etichettaCentralino = (s: SlotPiano) => s.descrizione || 'Centralino'

/** Descrizione breve di uno slot, nella forma dei titoli delle card del giorno. */
export function titoloSlot(s: SlotPiano): string {
  if (s.ruolo === 'centralino') return conTurno('Centralino', s)
  if (s.macro === 'ASSISTENZA') return 'Assistenza'
  if (s.macro === 'GETTONE') return 'Gettone'
  // Il foglio non dà un titolo: lo dice la card, non se ne inventa uno.
  if (senzaTitolo(s)) return conTurno('Senza titolo', s)
  return conTurno(s.macro, s)
}

export function titoloBlocco(gruppo: SlotPiano[]): string {
  const primo = gruppo[0]
  if (primo.ruolo === 'centralino') return 'Centralino'
  if (primo.macro === 'ASSISTENZA') return 'Assistenza'
  if (primo.macro === 'GETTONE') return 'Gettone'
  if (senzaTitolo(primo)) return conTurno('Senza titolo', primo)
  return conTurno(primo.macro, primo)
}

/**
 * Parola fra parentesi nel titolo dell'evento: per H12/H24 il turno com'è
 * scritto nel foglio ("CVS (SERA)", "CVS (CVB)"). Il centralino si controlla
 * prima della macro: il parser gli dà H24, e senza il controllo prenderebbe
 * il turno.
 */
export function etichettaEvento(s: SlotPiano): string {
  if (s.ruolo === 'centralino') return 'centralino'
  if (s.macro === 'GETTONE') return 'gettone'
  if (s.macro === 'ASSISTENZA') return 'assistenza'
  if (s.macro === 'H12' || s.macro === 'H24') return s.descrizione || 'altro'
  return 'altro'
}

/**
 * Titolo dell'evento nel calendario. Per un'assistenza c'è anche la
 * descrizione: due assistenze alla stessa ora avevano lo stesso titolo, e
 * quindi lo stesso UID, e il calendario ne teneva una sola.
 */
export function titoloEvento(s: SlotPiano): string {
  const etichetta = etichettaEvento(s)
  const descrizione = s.descrizione.trim()
  return etichetta === 'assistenza' && descrizione ? `CVS (assistenza: ${descrizione})` : `CVS (${etichetta})`
}

/** Posizione della parola nella giornata; un'altra parola (o nessuna) va in fondo. */
export const indiceParola = (s: SlotPiano) => {
  const p = parola(s)
  return p ? PAROLE.indexOf(p) : PAROLE.length
}

/**
 * Posizione della card nel dettaglio del giorno, nella sequenza voluta
 * dall'utente: H24 mattina e pomeriggio, centralino di giorno, H12 mattina
 * e pomeriggio, H24 sera e notte, centralino di sera, H12 di sera,
 * assistenze, gettoni, altro.
 */
export function prioritaBlocco(gruppo: SlotPiano[]): number {
  const primo = gruppo[0]
  const p = parola(primo)
  if (primo.ruolo === 'centralino') return gruppo.some((s) => parola(s) === 'mattina' || parola(s) === 'pomeriggio') ? 2 : 7
  // Un H24 con un'altra parola (per esempio "CVB") va dopo la notte: a
  // parità di priorità indiceParola lo mette in fondo.
  if (primo.macro === 'H24') return p ? { mattina: 0, pomeriggio: 1, sera: 5, notte: 6 }[p] : 6
  // Un H12 di sera, di notte o con un'altra parola resta un equipaggio di
  // emergenza: subito dopo il centralino serale, prima di assistenze e gettoni.
  if (primo.macro === 'H12') return p ? { mattina: 3, pomeriggio: 4, sera: 8, notte: 8 }[p] : 8
  if (primo.macro === 'ASSISTENZA') return 9
  if (primo.macro === 'GETTONE') return 10
  return 11
}

export const ora = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

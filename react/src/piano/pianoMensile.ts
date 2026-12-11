import { leggiXlsx, type Foglio } from './xlsx'

// Piano turni mensile dell'associazione (lib/utils/piano_mensile.dart): dal
// file XLSX del foglio Google estrae, per ogni giorno, gli slot di
// equipaggio, assegnati e buchi. Stessa struttura del foglio e stessi casi
// della versione Flutter (e del tool HTML da cui è nato):
// - una scheda per giorno: "LUN 1", "MAR 2", anche "GIO DIURNO 5"; contano
//   il giorno della settimana in testa e il numero in coda. "DIURNO" non
//   cambia la lettura: fasce e centralino si leggono dalle celle;
// - B2 della prima scheda: data di inizio mese (mese e anno);
// - dalla riga 6 in giù, blocchi riconosciuti dalla colonna A:
//   * H12/H24/ASSISTENZA/GETTONE: 4 righe di ruoli (Autista, Cs, Terzo,
//     Quarto), poi zero o più righe "SOC/ALL" o "ALL" in colonna B, persone
//     in più che non sono mai un buco. In colonna A la seconda riga dice
//     cos'è il turno ("SERA", "NOTTE", "CVB", il nome dell'assistenza) e la
//     terza l'orario: si tengono come testo, senza fasce preimpostate e
//     senza default. Un'assistenza o un gettone senza descrizione né nomi è
//     spazio predisposto e si salta;
//   * CENTRALINO: in colonna B la prima riga dice il turno ("MATTINA",
//     "SERA"); la seconda è un secondo turno se in colonna B ha un testo che
//     non è un ruolo ("POMERIGGIO" sì, "ALL" no). L'orario è nella riga
//     sotto il titolo, con due turni i due intervalli separati da "/";
//   * blocco senza titolo: colonna A vuota sulla riga che in colonna B ha
//     "AUT". Nei fogli veri sono turni compilati a metà o annullati: con
//     almeno un nome si legge come gli altri, con macro vuota, e la UI lo
//     segnala come da sistemare; senza nomi è spazio predisposto;
//   * USCITA MEZZI: blocco fisso di 6 righe da saltare.
// - Colonna C: chi è di turno; D: possibili sostituti (entrambe vuote =
//   buco); I: nota della riga.

export type RuoloPiano = 'autista' | 'cs' | 'terzo' | 'quarto' | 'centralino' | 'aggiuntivo'

/** Nell'ordine delle righe del blocco; i nomi sono quelli della cache di Flutter. */
export const RUOLI_PIANO: RuoloPiano[] = ['autista', 'cs', 'terzo', 'quarto', 'centralino', 'aggiuntivo']

export const ETICHETTA_RUOLO: Record<RuoloPiano, string> = {
  autista: 'Autista',
  cs: 'Cs',
  terzo: 'Terzo',
  quarto: 'Quarto',
  centralino: 'Centralino',
  aggiuntivo: 'Aggiuntivo',
}

export interface SlotPiano {
  giorno: number
  /**
   * Progressivo del blocco in tutto il file: due ambulanze H12 nello stesso
   * turno restano equipaggi distinti invece di mescolare i ruoli.
   */
  blocco: number
  /** H12 / H24 / ASSISTENZA / GETTONE (il centralino ha H24); vuota = blocco senza titolo nel foglio. */
  macro: string
  ruolo: RuoloPiano
  titolare: string
  sostituti: string
  /** Orario del blocco com'è scritto nel foglio, per esempio "18:30 - 23:30". */
  orario: string
  note: string
  /**
   * Cosa dice il foglio di questo turno, com'è scritto. Nei blocchi a 4
   * ruoli la seconda riga in colonna A: per le assistenze il nome
   * dell'evento, per H12/H24 il turno ("SERA", "NOTTE", ma anche "CVB").
   * Nel centralino la colonna B della sua riga ("MATTINA", "SERA"). Niente
   * fasce preimpostate: un H24 "CVB" 20:00 - 06:00 veniva classificato come
   * sera. Vuoto se il foglio non scrive niente.
   */
  descrizione: string
}

/** Riga aggiuntiva senza nessuno: un posto disponibile, non un buco. */
export const postoLibero = (s: SlotPiano) => s.ruolo === 'aggiuntivo' && !s.titolare && !s.sostituti
/** Blocco con i nomi ma senza titolo nel foglio: da sistemare nel foglio. */
export const senzaTitolo = (s: SlotPiano) => s.macro === ''
/**
 * Né titolare né sostituti (un giorno con solo il sostituto non è scoperto).
 * Non nei blocchi senza titolo: lì il segnale è "da sistemare" per tutto il
 * blocco, e i pallini dei buchi lo ripeterebbero.
 */
export const buco = (s: SlotPiano) => !postoLibero(s) && !senzaTitolo(s) && !s.titolare && !s.sostituti
export const assistenza = (s: SlotPiano) => s.macro === 'ASSISTENZA' || s.macro === 'GETTONE'

/** Inizio e fine dall'orario; ":" o "." e il trattino lungo di Google Sheets. */
export function orarioParsed(s: SlotPiano): { oraInizio: number; minInizio: number; oraFine: number; minFine: number } | null {
  const m = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/.exec(s.orario)
  if (!m) return null
  const [oraInizio, minInizio, oraFine, minFine] = [1, 2, 3, 4].map((i) => Number(m[i]))
  if (oraInizio > 23 || oraFine > 23 || minInizio > 59 || minFine > 59) return null
  return { oraInizio, minInizio, oraFine, minFine }
}

/**
 * Testo per la ricerca dei nomi: minuscolo e senza accenti, così "nicolo"
 * trova "Nicolò" (sul telefono l'accento spesso non si scrive).
 */
export const perRicerca = (testo: string) => testo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export class PianoMensile {
  private readonly perGiorno = new Map<number, SlotPiano[]>()
  readonly anno: number
  /** 1..12 */
  readonly mese: number
  /**
   * Mese non letto da B2 (cella vuota o illeggibile): vale il mese corrente,
   * come in Flutter, ma il foglio non si archivia sotto quel mese. Non va
   * nella cache: un piano rimesso in cache ha già il suo mese.
   */
  readonly meseIncerto: boolean

  constructor(anno: number, mese: number, slots: SlotPiano[], meseIncerto = false) {
    this.anno = anno
    this.mese = mese
    this.meseIncerto = meseIncerto
    for (const s of slots) {
      const lista = this.perGiorno.get(s.giorno)
      if (lista) lista.push(s)
      else this.perGiorno.set(s.giorno, [s])
    }
  }

  get giorniNelMese(): number {
    return new Date(this.anno, this.mese, 0).getDate()
  }

  private giorni(): number[] {
    return [...this.perGiorno.keys()].sort((a, b) => a - b)
  }

  /** Stesso JSON della cache di Flutter: le due versioni leggono la stessa cache. */
  toMap(): { anno: number; mese: number; slots: SlotPiano[] } {
    return { anno: this.anno, mese: this.mese, slots: this.giorni().flatMap((g) => this.delGiorno(g)) }
  }

  /** Lancia su un valore inatteso: chi legge la cache la tratta come assente. */
  static fromMap(map: unknown, meseIncerto = false): PianoMensile {
    const m = map as { anno: unknown; mese: unknown; slots: unknown }
    if (typeof m.anno !== 'number' || typeof m.mese !== 'number' || !Array.isArray(m.slots)) throw new Error('cache non valida')
    const testo = (v: unknown) => (typeof v === 'string' ? v : '')
    const slots = m.slots.map((x: Record<string, unknown>): SlotPiano => {
      if (typeof x.giorno !== 'number' || typeof x.blocco !== 'number' || typeof x.macro !== 'string') throw new Error('cache non valida')
      if (!RUOLI_PIANO.includes(x.ruolo as RuoloPiano)) throw new Error('cache non valida')
      // Le cache scritte prima hanno anche 'fascia': si ignora. Il centralino
      // lì ha la descrizione vuota, fino al refresh.
      return {
        giorno: x.giorno,
        blocco: x.blocco,
        macro: x.macro,
        ruolo: x.ruolo as RuoloPiano,
        titolare: testo(x.titolare),
        sostituti: testo(x.sostituti),
        orario: testo(x.orario),
        note: testo(x.note),
        descrizione: testo(x.descrizione),
      }
    })
    return new PianoMensile(m.anno, m.mese, slots, meseIncerto)
  }

  /** Slot del giorno nell'ordine del foglio. */
  delGiorno(giorno: number): SlotPiano[] {
    return this.perGiorno.get(giorno) ?? []
  }

  /** Buchi del giorno senza i ruoli esclusi (per esempio il Quarto, spesso scoperto per scelta). */
  buchiDelGiorno(giorno: number, ruoliEsclusi: ReadonlySet<RuoloPiano> = new Set()): SlotPiano[] {
    return this.delGiorno(giorno).filter((s) => buco(s) && !ruoliEsclusi.has(s.ruolo))
  }

  /**
   * Inizio e fine di uno slot. Se la fine non viene dopo l'inizio il turno
   * passa la mezzanotte e finisce il giorno dopo; Date sistema da sé il
   * cambio di mese, e l'ora resta quella dell'orologio anche col cambio
   * dell'ora legale.
   */
  intervalloEvento(s: SlotPiano): [Date, Date] | null {
    const o = orarioParsed(s)
    if (!o) return null
    const minutiInizio = o.oraInizio * 60 + o.minInizio
    const minutiFine = o.oraFine * 60 + o.minFine
    // Il giorno della fine si decide sugli orari scritti, non sulle Date: la
    // notte del cambio all'ora legale le 02:00 non esistono e Date le porta
    // alle 03:00, così un turno "02:00 - 03:00" sembrava passare la
    // mezzanotte e durava 24 ore.
    const giornoFine = minutiFine > minutiInizio ? s.giorno : s.giorno + 1
    const inizio = new Date(this.anno, this.mese - 1, s.giorno, o.oraInizio, o.minInizio)
    let fine = new Date(this.anno, this.mese - 1, giornoFine, o.oraFine, o.minFine)
    // Inizio spostato in avanti dall'ora che non esiste: la fine tiene la
    // durata scritta nel foglio, invece di un evento lungo zero minuti.
    if (fine <= inizio) fine = new Date(inizio.getTime() + ((minutiFine - minutiInizio + 1440) % 1440 || 1440) * 60_000)
    return [inizio, fine]
  }

  /** Ogni comparsa del nome, da titolare o sostituto, in ordine. Vuoto per una ricerca vuota. */
  cercaNome(nome: string): SlotPiano[] {
    const q = perRicerca(nome.trim())
    if (!q) return []
    return this.giorni().flatMap((g) => this.delGiorno(g).filter((s) => perRicerca(s.titolare).includes(q) || perRicerca(s.sostituti).includes(q)))
  }

  /**
   * Slot in cui il nome è davvero in servizio: quando sostituisce, o quando
   * è titolare e nessuno lo sostituisce. Un titolare sostituito quel giorno
   * non lavora.
   */
  slotInServizio(nome: string): SlotPiano[] {
    const q = perRicerca(nome.trim())
    if (!q) return []
    return this.giorni().flatMap((g) =>
      this.delGiorno(g).filter((s) => perRicerca(s.sostituti).includes(q) || (perRicerca(s.titolare).includes(q) && !s.sostituti)),
    )
  }

  giorniInServizio(nome: string): Set<number> {
    return new Set(this.slotInServizio(nome).map((s) => s.giorno))
  }
}

const PREFISSI_GIORNO = new Set(['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'])
const MACRO_BLOCCHI = new Set(['H12', 'H24', 'ASSISTENZA', 'GETTONE', 'CENTRALINO'])

/** Etichette dei ruoli in colonna B: nel centralino una riga con una di queste ("ALL" sotto "SERA") non è un secondo turno. */
const ETICHETTE_RUOLO = new Set(['AUT', 'CAP', 'SOC', 'ALL', 'SOC/ALL'])

/** "LUN 12" -> 12, "GIO DIURNO 5" -> 5. */
function numeroGiorno(nome: string): number | null {
  const m = /(\d+)\s*$/.exec(nome.trim())
  return m ? Number(m[1]) : null
}

/** Seriale Excel: giorni dal 30/12/1899. */
function daSeriale(seriale: number): [number, number] {
  const d = new Date(1899, 11, 30 + Math.round(seriale))
  return [d.getFullYear(), d.getMonth() + 1]
}

/** Mese e anno da B2: data (seriale) o testo "gg/mm/aaaa"; altrimenti il mese corrente. */
/** Anno e mese da B2; null se non si leggono (allora vale il mese corrente). */
function dataInizio(foglio: Foglio): [number, number] | null {
  const v = foglio[1]?.[1]
  if (typeof v === 'number') return daSeriale(v)
  if (typeof v === 'string') {
    const parti = v.trim().split('/')
    if (parti.length === 3) {
      const mese = Number.parseInt(parti[1], 10)
      const anno = Number.parseInt(parti[2], 10)
      if (Number.isFinite(mese) && Number.isFinite(anno) && mese >= 1 && mese <= 12) return [anno, mese]
    }
  }
  return null
}

/** Nome di una scheda giorno ("LUN 1", "MAR 2"...). */
const schedaGiorno = (nome: string) => {
  const up = nome.trim().toUpperCase()
  return up.length >= 3 && PREFISSI_GIORNO.has(up.slice(0, 3))
}

/** Lancia un Error col messaggio da mostrare se il file non ha la struttura attesa. */
export function parsePianoMensile(byte: Uint8Array, adesso = new Date()): PianoMensile {
  // Si decomprimono solo le schede giorno: le altre (riepiloghi, elenchi)
  // non servono e sarebbero solo memoria e tempo in più.
  const tabelle = leggiXlsx(byte, schedaGiorno)
  const fogli = [...tabelle.keys()]
  if (fogli.length === 0) throw new Error('Nessuna scheda giorno trovata (nomi tipo "LUN 1", "MAR 2"...): è il foglio dei turni?')
  const letta = dataInizio(tabelle.get(fogli[0]) ?? [])
  const [anno, mese] = letta ?? [adesso.getFullYear(), adesso.getMonth() + 1]
  // Un giorno oltre la fine del mese (un refuso, "MAR 31" in un mese di 30)
  // si scarta qui: Date lo sposterebbe in silenzio al mese dopo.
  const giorniNelMese = new Date(anno, mese, 0).getDate()
  const slots: SlotPiano[] = []
  // Contatore unico per il file: un giorno ha due schede (diurna e
  // notturna) e un contatore per scheda mescolerebbe due equipaggi.
  let blocco = 0
  for (const nome of fogli) {
    const giorno = numeroGiorno(nome)
    if (giorno === null || giorno < 1 || giorno > giorniNelMese) continue
    blocco = leggiScheda(tabelle.get(nome) ?? [], giorno, blocco, slots)
  }
  return new PianoMensile(anno, mese, slots, letta === null)
}

function leggiScheda(foglio: Foglio, giorno: number, bloccoIniziale: number, slots: SlotPiano[]): number {
  let blocco = bloccoIniziale
  const maxRiga = foglio.length
  // Riga da 1 come nel foglio, colonna da 0. I numeri diventano testo come
  // in Flutter ("5", "5.5").
  const testo = (riga: number, colonna: number) => {
    const v = foglio[riga - 1]?.[colonna]
    return v === null || v === undefined ? '' : String(v).trim()
  }
  const titolare = (r: number) => testo(r, 2)
  const sostituti = (r: number) => testo(r, 3)
  const note = (r: number) => testo(r, 8)
  // Nel foglio vero compaiono sia "SOC/ALL" sia "ALL", anche nello stesso
  // blocco. Solo queste: un blocco attaccato senza riga vuota inizia con "AUT".
  const rigaAggiuntiva = (r: number) => ['SOC/ALL', 'ALL'].includes(testo(r, 1).toUpperCase().replaceAll(' ', ''))
  const rigaVuota = (r: number) => !titolare(r) && !sostituti(r)
  const slot = (r: number, ruolo: RuoloPiano, macro: string, orario: string, descrizione: string): SlotPiano => ({
    giorno,
    blocco,
    macro,
    ruolo,
    titolare: titolare(r),
    sostituti: sostituti(r),
    orario,
    note: note(r),
    descrizione,
  })

  let r = 6
  while (r <= maxRiga) {
    const valA = testo(r, 0).toUpperCase()
    if (valA === 'USCITA MEZZI') {
      r += 6
      continue
    }
    // Blocco senza titolo: colonna A vuota, ma è la riga dell'Autista. Nei
    // fogli veri (per esempio GIO 10 dicembre 2026) sono turni compilati a
    // metà o annullati, che prima sparivano: si leggono con macro vuota.
    const bloccoSenzaTitolo = valA === '' && testo(r, 1).toUpperCase() === 'AUT'
    if (!MACRO_BLOCCHI.has(valA) && !bloccoSenzaTitolo) {
      r++
      continue
    }
    if (valA === 'CENTRALINO') {
      // Macro H24 come nel tool HTML: a distinguerlo basta il ruolo.
      blocco++
      const orari = testo(r + 1, 0).trim().split('/')
      // Il turno di ogni riga è scritto in colonna B, non si deduce da
      // "DIURNO". La prima riga è sempre uno slot; la seconda solo se in
      // colonna B ha un testo che non è un ruolo (nella serale c'è "ALL").
      slots.push(slot(r, 'centralino', 'H24', orari[0].trim(), testo(r, 1)))
      const seconda = testo(r + 1, 1)
      if (seconda && !ETICHETTE_RUOLO.has(seconda.toUpperCase().replaceAll(' ', ''))) {
        slots.push(slot(r + 1, 'centralino', 'H24', orari.length > 1 ? orari[1].trim() : '', seconda))
      }
      r += 3
      continue
    }

    // Blocco a 4 ruoli: in colonna A titolo, descrizione del turno,
    // orario e monte ore; il ruolo si ricava dalla posizione della riga.
    const descrizioneTesto = testo(r + 1, 0)
    const descrizione = descrizioneTesto.toUpperCase()
    const orario = testo(r + 2, 0)
    // Righe in più dopo i 4 ruoli; il titolo di un altro blocco chiude comunque.
    let aggiuntive = 0
    while (r + 4 + aggiuntive <= maxRiga && rigaAggiuntiva(r + 4 + aggiuntive) && !MACRO_BLOCCHI.has(testo(r + 4 + aggiuntive, 0).toUpperCase())) {
      aggiuntive++
    }
    const righeBlocco = 4 + aggiuntive

    // Senza descrizione né nomi è spazio predisposto: ogni scheda ne ha due o tre senza titolo.
    if (valA === 'ASSISTENZA' || valA === 'GETTONE' || bloccoSenzaTitolo) {
      const descrizioneVuota = descrizione.replace(/[^A-Z0-9]/g, '') === ''
      const nessunNome = Array.from({ length: righeBlocco }, (_, i) => r + i).every(rigaVuota)
      if (descrizioneVuota && nessunNome) {
        r += righeBlocco
        continue
      }
    }

    blocco++
    const ruoli: RuoloPiano[] = ['autista', 'cs', 'terzo', 'quarto']
    ruoli.forEach((ruolo, i) => slots.push(slot(r + i, ruolo, valA, orario, descrizioneTesto)))
    // Righe in più anche vuote: il dettaglio mostra il posto libero.
    for (let i = 4; i < righeBlocco; i++) slots.push(slot(r + i, 'aggiuntivo', valA, orario, descrizioneTesto))
    r += righeBlocco
  }
  return blocco
}

import type { Riga, Valore } from '../db/tipi'

// Modelli dei dati, come lib/db/models.dart. I campi hanno gli stessi nomi
// delle colonne (snake_case): così una riga letta dal database è già quasi un
// modello, e i backup restano uguali. Le colonne JSON (tipologie, campi) si
// decodificano in lettura e si ricodificano in scrittura.

export interface Associazione {
  id: string
  nome: string
  colore: string | null
}

export interface Persona {
  id: string
  nome: string
  cognome: string
}

/** "Cognome Nome", come nelle liste della versione Flutter. */
export const nomeCompleto = (p: Pick<Persona, 'nome' | 'cognome'>) => `${p.cognome} ${p.nome}`

export interface Ospedale {
  id: string
  nome: string
  citta: string | null
  via: string | null
  /** Coordinate dal geocoding: null finché non risolte, e allora niente mappa. */
  lat: number | null
  lng: number | null
  regione: string | null
}

/** "Nome - Città" oppure solo "Nome". */
export const etichettaOspedale = (o: Pick<Ospedale, 'nome' | 'citta'>) => (o.citta ? `${o.nome} - ${o.citta}` : o.nome)

export interface TipologiaTurno {
  id: string
  nome: string
  ordine: number
  colore: string | null
}

/** I dieci posti dell'equipaggio: due parti (prima e dopo il cambio) per cinque ruoli. */
export const RUOLI = [
  { chiave: 'autista', nome: 'Autista' },
  { chiave: 'cs', nome: 'Capo servizio' },
  { chiave: 'terzo', nome: 'Terzo' },
  { chiave: 'quarto', nome: 'Quarto' },
  { chiave: 'centralinista', nome: 'Centralinista' },
] as const

export type ChiaveRuolo = (typeof RUOLI)[number]['chiave']
export type CampoEquipaggio = `eq${1 | 2}_${ChiaveRuolo}_id`

export const CAMPI_EQUIPAGGIO: CampoEquipaggio[] = ([1, 2] as const).flatMap((parte) =>
  RUOLI.map((r) => `eq${parte}_${r.chiave}_id` as CampoEquipaggio),
)

export type Equipaggio = Record<CampoEquipaggio, string | null>

/** Le colonne comuni a turni e assistenze. */
interface Attivita extends Equipaggio {
  id: string
  associazione_id: string | null
  numero_progressivo: number | null
  data: string
  ore: number | null
  /** Testo corto tipo "12:00 - 18:00" (fino alla DB v13 si chiamava descrizione). */
  orario: string | null
  note: string | null
  created_at: string | null
  /** Dal JOIN con associazioni, solo in lettura. */
  associazione_nome?: string | null
  associazione_colore?: string | null
}

export interface Turno extends Attivita {
  /** Id delle tipologie, la primaria per prima. */
  tipologie: string[]
  num_servizi: number
  /** true se l'equipaggio è cambiato a metà turno. */
  cambio_meta: boolean
}

export type Assistenza = Attivita

export const CODICI_CHIAMATA = ['VERDE', 'GIALLO', 'ROSSO', 'DIMISSIONE'] as const
export const CODICI_USCITA = ['VERDE', 'GIALLO', 'ROSSO', 'NERO', 'VUOTO', 'RIFIUTO'] as const

export interface Servizio {
  id: string
  turno_id: string
  codice_chiamata: string | null
  codice_uscita: string | null
  ospedale_id: string | null
  descrizione: string | null
  ordine: number
  /** Valori dei campi personalizzati: id campo -> valore (vedi campi.ts). */
  campi: Record<string, unknown>
  ospedale_nome?: string | null
  ospedale_citta?: string | null
}

export interface Materiale {
  id: string
  nome: string
}

export const POSIZIONI_MATERIALE = ['AMBULANZA', 'BOMBOLINO', 'ZAINO'] as const

export interface MaterialeUsato {
  id: string
  materiale_id: string
  quantita: number
  /** Testo libero ("flaconi", "ml"): le unità in ambulanza sono troppo varie. */
  unita: string | null
  posizione: string | null
  /** Nome del mezzo (due cifre, dal backend): testo, non una foreign key. */
  mezzo: string | null
  note: string | null
  created_at: string | null
  materiale_nome?: string | null
}

/** "3 flaconi", "500 ml", "2". */
export const etichettaQuantita = (m: Pick<MaterialeUsato, 'quantita' | 'unita'>) =>
  m.unita ? `${m.quantita} ${m.unita}` : String(m.quantita)

export interface Tessera {
  id: string
  nome: string
  valore: string
  /** Simbologia: code128, ean13, ean8, qr (vedi tessere.ts). */
  tipo: string
  note: string | null
}

// --- Conversioni riga <-> modello -------------------------------------------

const testo = (v: Valore | undefined): string | null => (typeof v === 'string' ? v : null)
const numero = (v: Valore | undefined): number | null => (typeof v === 'number' ? v : null)

/** Un array JSON di stringhe; un valore rovinato vale []. */
export function decodificaListaId(grezzo: Valore | undefined): string[] {
  if (typeof grezzo !== 'string' || grezzo === '') return []
  try {
    const v: unknown = JSON.parse(grezzo)
    return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []
  } catch {
    return []
  }
}

function equipaggioDaRiga(r: Riga): Equipaggio {
  return Object.fromEntries(CAMPI_EQUIPAGGIO.map((c) => [c, testo(r[c])])) as Equipaggio
}

function attivitaDaRiga(r: Riga): Attivita {
  return {
    id: r.id as string,
    associazione_id: testo(r.associazione_id),
    numero_progressivo: numero(r.numero_progressivo),
    data: r.data as string,
    ore: numero(r.ore),
    orario: testo(r.orario),
    note: testo(r.note),
    created_at: testo(r.created_at),
    associazione_nome: testo(r.associazione_nome),
    associazione_colore: testo(r.associazione_colore),
    ...equipaggioDaRiga(r),
  }
}

export function turnoDaRiga(r: Riga): Turno {
  return {
    ...attivitaDaRiga(r),
    tipologie: decodificaListaId(r.tipologie),
    num_servizi: numero(r.num_servizi) ?? 0,
    cambio_meta: r.cambio_meta === 1,
  }
}

export const assistenzaDaRiga = (r: Riga): Assistenza => attivitaDaRiga(r)

export function servizioDaRiga(r: Riga): Servizio {
  return {
    id: r.id as string,
    turno_id: r.turno_id as string,
    codice_chiamata: testo(r.codice_chiamata),
    codice_uscita: testo(r.codice_uscita),
    ospedale_id: testo(r.ospedale_id),
    descrizione: testo(r.descrizione),
    ordine: numero(r.ordine) ?? 0,
    campi: decodificaCampi(r.campi),
    ospedale_nome: testo(r.ospedale_nome),
    ospedale_citta: testo(r.ospedale_citta),
  }
}

/**
 * La colonna `servizi.campi` (oggetto JSON id campo -> valore). Un valore
 * assente o rovinato diventa {} invece di far fallire la lettura.
 */
export function decodificaCampi(grezzo: unknown): Record<string, unknown> {
  if (typeof grezzo !== 'string' || grezzo === '') return {}
  try {
    const v: unknown = JSON.parse(grezzo)
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {}
  } catch {
    return {}
  }
}

export function ospedaleDaRiga(r: Riga): Ospedale {
  return {
    id: r.id as string,
    nome: r.nome as string,
    citta: testo(r.citta),
    via: testo(r.via),
    lat: numero(r.lat),
    lng: numero(r.lng),
    regione: testo(r.regione),
  }
}

export function materialeUsatoDaRiga(r: Riga): MaterialeUsato {
  return {
    id: r.id as string,
    materiale_id: r.materiale_id as string,
    quantita: numero(r.quantita) ?? 1,
    unita: testo(r.unita),
    posizione: testo(r.posizione),
    mezzo: testo(r.mezzo),
    note: testo(r.note),
    created_at: testo(r.created_at),
    materiale_nome: testo(r.materiale_nome),
  }
}

/** Un turno vuoto per il modulo "nuovo turno". */
export function turnoVuoto(id: string, data: string): Turno {
  return {
    id,
    associazione_id: null,
    numero_progressivo: null,
    data,
    ore: null,
    orario: null,
    note: null,
    created_at: null,
    tipologie: [],
    num_servizi: 0,
    cambio_meta: false,
    ...(Object.fromEntries(CAMPI_EQUIPAGGIO.map((c) => [c, null])) as Equipaggio),
  }
}

export function assistenzaVuota(id: string, data: string): Assistenza {
  const { tipologie: _t, num_servizi: _n, cambio_meta: _c, ...resto } = turnoVuoto(id, data)
  return resto
}

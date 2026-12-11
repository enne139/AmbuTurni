import type { Riga } from '../db/tipi'

// Campi personalizzati dei servizi (DB v15-v19), come CampoServizio in
// lib/db/models.dart. Le definizioni stanno in `campi_servizio`, i valori di
// ogni servizio nella colonna JSON `servizi.campi` (id campo -> valore).

export const TIPO = {
  tendina: 'TENDINA',
  colori: 'COLORI',
  testo: 'TESTO',
  numero: 'NUMERO',
  /** Un'ora del giorno, valore "HH:MM". */
  orario: 'ORARIO',
  /** Scelta multipla: valore = lista di id. */
  combo: 'COMBO',
  /** Come la combo, ma si cerca scrivendo (elenchi lunghi). */
  comboRicerca: 'COMBO_RICERCA',
  /** Una riga per valore dell'elenco con un'ora accanto: id riga -> "HH:MM". */
  tabellaOrari: 'TABELLA_ORARI',
  /** Speciale, uno e fisso: {"sesso": id opzione, "eta": numero}. */
  sessoEta: 'SESSO_ETA',
} as const

/** Tipi che si possono scegliere creando un campo (lo speciale no). */
export const TIPI_CAMPO: string[] = [
  TIPO.tendina, TIPO.colori, TIPO.testo, TIPO.numero, TIPO.orario, TIPO.combo, TIPO.comboRicerca, TIPO.tabellaOrari,
]

const tipoMultiplo = (tipo: string) => tipo === TIPO.combo || tipo === TIPO.comboRicerca

/** Tipi con un elenco di valori da impostare. */
export const tipoConOpzioni = (tipo: string) =>
  tipo === TIPO.tendina ||
  tipo === TIPO.colori ||
  tipo === TIPO.combo ||
  tipo === TIPO.comboRicerca ||
  tipo === TIPO.tabellaOrari ||
  tipo === TIPO.sessoEta

const FORMATO_ORARIO = /^([01]\d|2[0-3]):[0-5]\d$/

export function nomeTipoCampo(tipo: string): string {
  switch (tipo) {
    case TIPO.tendina: return 'Tendina'
    case TIPO.colori: return 'Colori'
    case TIPO.testo: return 'Testo'
    case TIPO.numero: return 'Numero'
    case TIPO.orario: return 'Orario'
    case TIPO.combo: return 'Combo box'
    case TIPO.comboRicerca: return 'Combo con ricerca'
    case TIPO.tabellaOrari: return 'Tabella orari'
    case TIPO.sessoEta: return 'Sesso ed età'
    default: return tipo
  }
}

/**
 * Un valore possibile di un campo con elenco. Nei servizi si salva l'id, non
 * il nome: rinominare un valore non richiede di toccare i servizi.
 */
export interface OpzioneCampo {
  id: string
  nome: string
  /** "#RRGGBB", solo per i campi a colori. */
  colore?: string | null
}

export interface CampoServizio {
  id: string
  nome: string
  tipo: string
  opzioni: OpzioneCampo[]
  /** Un campo nascosto non compare nei moduli, ma i valori salvati restano. */
  visibile: boolean
  ordine: number
}

export const campoSpeciale = (c: Pick<CampoServizio, 'tipo'>) => c.tipo === TIPO.sessoEta

/**
 * false per un tipo che questa versione non conosce (un backup di una
 * versione più nuova): un campo così non si mostra nel modulo del servizio.
 */
export const tipoSupportato = (c: Pick<CampoServizio, 'tipo'>) => TIPI_CAMPO.includes(c.tipo) || campoSpeciale(c)

export const opzione = (c: CampoServizio, id: unknown): OpzioneCampo | null =>
  typeof id === 'string' ? (c.opzioni.find((o) => o.id === id) ?? null) : null

const eMappa = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * La parte di [valore] che vale per il campo com'è definito adesso, o null.
 * Serve a capire cosa togliere dai servizi quando cambia la definizione, e a
 * non mostrare valori orfani. Per lo speciale si tiene la parte buona.
 */
export function pulisci(c: CampoServizio, valore: unknown): unknown {
  switch (c.tipo) {
    case TIPO.tendina:
    case TIPO.colori:
      return typeof valore === 'string' && opzione(c, valore) ? valore : null
    case TIPO.testo:
      return typeof valore === 'string' && valore !== '' ? valore : null
    case TIPO.combo:
    case TIPO.comboRicerca: {
      if (!Array.isArray(valore)) return null
      const scelti: string[] = []
      for (const id of valore) {
        if (typeof id === 'string' && opzione(c, id) && !scelti.includes(id)) scelti.push(id)
      }
      return scelti.length === 0 ? null : scelti
    }
    case TIPO.numero:
      return typeof valore === 'number' && Number.isFinite(valore) ? valore : null
    case TIPO.orario:
      return typeof valore === 'string' && FORMATO_ORARIO.test(valore) ? valore : null
    case TIPO.tabellaOrari: {
      if (!eMappa(valore)) return null
      const orari: Record<string, string> = {}
      for (const o of c.opzioni) {
        const ora = valore[o.id]
        if (typeof ora === 'string' && FORMATO_ORARIO.test(ora)) orari[o.id] = ora
      }
      return Object.keys(orari).length === 0 ? null : orari
    }
    case TIPO.sessoEta: {
      if (!eMappa(valore)) return null
      const parti: Record<string, unknown> = {}
      if (typeof valore.sesso === 'string' && opzione(c, valore.sesso)) parti.sesso = valore.sesso
      if (typeof valore.eta === 'number' && Number.isFinite(valore.eta)) parti.eta = valore.eta
      return Object.keys(parti).length === 0 ? null : parti
    }
  }
  return null
}

export const valoreValido = (c: CampoServizio, valore: unknown) => pulisci(c, valore) !== null

/**
 * Il valore che un servizio aveva col campo definito come [vecchio], portato
 * nella definizione attuale. Da tendina a combo l'id diventa una lista di uno;
 * da combo a tendina resta il primo scelto. Negli altri casi è pulisci.
 */
export function convertiDa(c: CampoServizio, vecchio: CampoServizio, valore: unknown): unknown {
  const daScelta = vecchio.tipo === TIPO.tendina || vecchio.tipo === TIPO.colori
  const aScelta = c.tipo === TIPO.tendina || c.tipo === TIPO.colori
  if (daScelta && tipoMultiplo(c.tipo)) return pulisci(c, typeof valore === 'string' ? [valore] : null)
  if (tipoMultiplo(vecchio.tipo) && aScelta) {
    if (!Array.isArray(valore)) return null
    for (const id of valore) {
      const v = pulisci(c, id)
      if (v !== null) return v
    }
    return null
  }
  return pulisci(c, valore)
}

export const sessoDi = (c: CampoServizio, valore: unknown): OpzioneCampo | null =>
  campoSpeciale(c) && eMappa(valore) ? opzione(c, valore.sesso) : null

export const etaDi = (c: CampoServizio, valore: unknown): number | null =>
  campoSpeciale(c) && eMappa(valore) && typeof valore.eta === 'number' ? valore.eta : null

/** Testo da mostrare per [valore], o null se è vuoto o non vale più. */
export function etichetta(c: CampoServizio, valore: unknown): string | null {
  const v = pulisci(c, valore)
  if (v === null) return null
  if (campoSpeciale(c)) {
    const sesso = sessoDi(c, v)
    const eta = etaDi(c, v)
    return [sesso?.nome, eta !== null ? `${formatNumeroCampo(eta)} anni` : null].filter(Boolean).join(' · ')
  }
  if (c.tipo === TIPO.tendina || c.tipo === TIPO.colori) return opzione(c, v)!.nome
  if (c.tipo === TIPO.tabellaOrari) {
    const orari = v as Record<string, string>
    return c.opzioni.filter((o) => o.id in orari).map((o) => `${o.nome} ${orari[o.id]}`).join(', ')
  }
  // Combo: i nomi nell'ordine dell'elenco, non in quello della scelta.
  if (tipoMultiplo(c.tipo)) return c.opzioni.filter((o) => (v as string[]).includes(o.id)).map((o) => o.nome).join(', ')
  if (typeof v === 'number') return formatNumeroCampo(v)
  return v as string
}

/**
 * true se passando da [vecchio] a [nuovo] un valore salvato perde qualcosa.
 * Un valore che cambia solo forma (tendina <-> combo con un solo id) non perde.
 */
export function valorePerso(vecchio: unknown, nuovo: unknown): boolean {
  if (vecchio === null || vecchio === undefined) return false
  if (nuovo === null || nuovo === undefined) return true
  if (eMappa(vecchio) && eMappa(nuovo)) return Object.keys(nuovo).length < Object.keys(vecchio).length
  if (Array.isArray(vecchio) && Array.isArray(nuovo)) return nuovo.length < vecchio.length
  if (Array.isArray(vecchio) && !Array.isArray(nuovo)) return vecchio.length > 1
  return false
}

/** Uguaglianza dei valori, anche per mappe con le chiavi in altro ordine. */
export function stessoValoreCampo(a: unknown, b: unknown): boolean {
  if (eMappa(a) && eMappa(b)) {
    const chiavi = Object.keys(a)
    return chiavi.length === Object.keys(b).length && chiavi.every((k) => k in b && a[k] === b[k])
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i])
  return (a ?? null) === (b ?? null)
}

/** "45" se intero, "37,5" altrimenti. */
export function formatNumeroCampo(n: number): string {
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',')
}

/** Numero scritto con la virgola o col punto; null se non è un numero. */
export function parseNumeroCampo(testo: string): number | null {
  const t = testo.trim().replace(',', '.')
  if (t === '' || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function campoDaRiga(r: Riga): CampoServizio {
  const opzioni: OpzioneCampo[] = []
  if (typeof r.opzioni === 'string' && r.opzioni !== '') {
    try {
      const v: unknown = JSON.parse(r.opzioni)
      if (Array.isArray(v)) {
        for (const o of v) {
          if (eMappa(o) && typeof o.id === 'string' && typeof o.nome === 'string') {
            opzioni.push({ id: o.id, nome: o.nome, colore: typeof o.colore === 'string' ? o.colore : null })
          }
        }
      }
    } catch {
      // JSON rovinato: il campo resta senza valori, gli altri si leggono.
    }
  }
  return {
    id: r.id as string,
    nome: r.nome as string,
    tipo: r.tipo as string,
    opzioni,
    visibile: (r.visibile ?? 1) === 1,
    ordine: typeof r.ordine === 'number' ? r.ordine : 0,
  }
}

/** Le opzioni come le salva la versione Flutter: `colore` solo se c'è. */
export function opzioniInJson(opzioni: OpzioneCampo[]): string {
  return JSON.stringify(opzioni.map((o) => (o.colore ? { id: o.id, nome: o.nome, colore: o.colore } : { id: o.id, nome: o.nome })))
}

/** Primo colore della palette che nessuno usa ancora (il primo se sono tutti presi): ogni valore nuovo ne ha uno diverso. */
export function coloreLibero(usati: Iterable<string | null | undefined>, palette: readonly string[]): string {
  const presi = new Set(usati)
  return palette.find((c) => !presi.has(c)) ?? palette[0]
}

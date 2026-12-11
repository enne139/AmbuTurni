// Formato del backup JSON, lo stesso della versione Flutter (lib/db/backup.dart).
// Qui c'è solo la parte che non tocca il database: leggere il file, controllarlo
// e normalizzare le righe dei formati vecchi. Si testa senza browser.

import { due } from '../utils/format'

/** Versione del formato scritta nei backup esportati (vedi backup.dart). */
export const VERSIONE_BACKUP = 2

/** Tabelle incluse nel backup, nell'ordine in cui si reinseriscono. */
export const TABELLE_BACKUP = [
  'associazioni',
  'persone',
  'ospedali',
  'tipologie_turno',
  'tipologie_assistenza',
  'turni',
  'servizi',
  'assistenze',
  'materiali',
  'materiali_usati',
  'campi_servizio',
  'tessere',
] as const

/**
 * Ordine di svuotamento prima dell'import: prima le righe figlie, poi i
 * padri. Con le foreign key spente non servirebbe, ma resta corretto se il
 * PRAGMA non venisse applicato.
 */
export const ORDINE_SVUOTAMENTO = [
  'servizi',
  'materiali_usati',
  'turni',
  'assistenze',
  'tipologie_turno',
  'tipologie_assistenza',
  'ospedali',
  'persone',
  'materiali',
  'associazioni',
  'campi_servizio',
  'tessere',
] as const

/**
 * Tabelle che si svuotano solo se il backup le contiene. `campi_servizio` è
 * configurazione, non dati: un backup precedente ai campi personalizzati
 * lascerebbe il dispositivo senza nemmeno i campi iniziali. `tessere` è
 * arrivata con la v20: un backup più vecchio le lascia com'erano, uno che le
 * contiene le sostituisce (prima non si svuotavano mai, e le tessere già
 * presenti facevano scartare le righe del backup per l'id doppio).
 */
export const TENUTE_SE_ASSENTI = new Set<string>(['campi_servizio', 'tessere'])

export type RigaBackup = Record<string, unknown>

export type BackupLetto =
  | {
      ok: true
      tabelle: Partial<Record<string, RigaBackup[]>>
      /** Tabelle presenti nel file ma non come elenco: saltate. */
      tabelleNonValide: string[]
      preferenze: Record<string, unknown> | null
      esportatoIl: string | null
    }
  | { ok: false; messaggio: string }

const eOggetto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Legge il testo di un backup e lo porta alla forma della DB v20, con gli
 * stessi controlli e messaggi di importBackup nella versione Flutter:
 * - backup della vecchia app React Native: tabelle sotto la chiave "tables";
 * - date dei turni "AAAA-MM-GGT00:00:00.000Z" (RN) ridotte a "AAAA-MM-GG";
 * - turni pre-v8 con tipologia_id/tipologie_extra fusi nella colonna tipologie;
 * - turni e assistenze fino alla v13 con descrizione al posto di orario.
 */
export function leggiBackup(testo: string): BackupLetto {
  let payload: unknown
  try {
    payload = JSON.parse(testo)
  } catch {
    return { ok: false, messaggio: 'File non valido (JSON malformato).' }
  }
  if (!eOggetto(payload)) return { ok: false, messaggio: 'File non valido (JSON malformato).' }

  const versioneGrezza = payload.version
  let versione: number
  if (versioneGrezza === undefined || versioneGrezza === null) versione = 0
  // Unica differenza voluta da Flutter: "version": 2.0 qui vale 2 (dopo
  // JSON.parse non si distingue da 2), là è un double e viene rifiutato.
  // Nessun backup vero lo scrive così, e accettarlo non fa danni.
  else if (typeof versioneGrezza === 'number' && Number.isInteger(versioneGrezza)) versione = versioneGrezza
  else return { ok: false, messaggio: 'File non valido: il campo "version" non è un numero.' }
  if (versione < 1) return { ok: false, messaggio: `Formato backup non supportato (versione ${versione}).` }

  let sorgente: Record<string, unknown>
  if ('tables' in payload) {
    if (!eOggetto(payload.tables)) {
      return { ok: false, messaggio: 'File non valido: il campo "tables" non è un oggetto.' }
    }
    sorgente = payload.tables
  } else {
    sorgente = payload
  }

  const tabelle: Partial<Record<string, RigaBackup[]>> = {}
  const tabelleNonValide: string[] = []
  for (const nome of TABELLE_BACKUP) {
    const righe = sorgente[nome]
    if (righe === undefined || righe === null) continue
    if (!Array.isArray(righe)) {
      tabelleNonValide.push(nome)
      continue
    }
    // Una riga che non è un oggetto si tiene così com'è: l'INSERT la
    // scarterà e finirà nel conteggio delle righe non valide.
    tabelle[nome] = righe.map((r) => (eOggetto(r) ? { ...r } : r)) as RigaBackup[]
  }

  tabelle.turni = tabelle.turni?.map((riga) => (eOggetto(riga) ? normalizzaTurno(riga) : riga))
  tabelle.assistenze = tabelle.assistenze?.map((riga) =>
    eOggetto(riga) ? descrizioneInOrario(riga) : riga,
  )

  return {
    ok: true,
    tabelle,
    tabelleNonValide,
    preferenze: eOggetto(payload.preferenze) ? payload.preferenze : null,
    esportatoIl: typeof payload.exportedAt === 'string' ? payload.exportedAt : null,
  }
}

function normalizzaTurno(riga: RigaBackup): RigaBackup {
  const data = riga.data
  if (typeof data === 'string' && data.length > 10) riga.data = data.substring(0, 10)
  if (!('tipologie' in riga)) {
    const tipologie: string[] = []
    const primaria = riga.tipologia_id
    if (typeof primaria === 'string' && primaria !== '') tipologie.push(primaria)
    const extra = riga.tipologie_extra
    if (typeof extra === 'string' && extra !== '') {
      try {
        const decodificate: unknown = JSON.parse(extra)
        if (Array.isArray(decodificate)) {
          tipologie.push(...decodificate.filter((t): t is string => typeof t === 'string'))
        }
      } catch {
        // Valore rovinato: la riga si importa senza le tipologie extra.
      }
    }
    riga.tipologie = JSON.stringify(tipologie)
  }
  delete riga.tipologia_id
  delete riga.tipologie_extra
  return descrizioneInOrario(riga)
}

/** `descrizione` -> `orario` per i backup fino alla DB v13 (vedi backup.dart). */
function descrizioneInOrario(riga: RigaBackup): RigaBackup {
  if ('descrizione' in riga) {
    const descrizione = riga.descrizione
    delete riga.descrizione
    if (!('orario' in riga)) riga.orario = descrizione
  }
  return riga
}

/** Timestamp leggibile per i nomi dei file esportati (AAAAMMGG_HH_MM). */
export function timestampFile(adesso = new Date()): string {
  return `${adesso.getFullYear()}${due(adesso.getMonth() + 1)}${due(adesso.getDate())}_${due(adesso.getHours())}_${due(adesso.getMinutes())}`
}

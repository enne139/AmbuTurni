import type { Db, Istruzione, Valore } from '../db/tipi'
import { leggiBool, leggiListaStringhe, leggiPref, leggiStringa, PREF, scriviPref } from '../utils/prefs'
import {
  leggiBackup,
  ORDINE_SVUOTAMENTO,
  TABELLE_BACKUP,
  TENUTE_SE_ASSENTI,
  VERSIONE_BACKUP,
  type RigaBackup,
} from './formato'

// Export e import del backup completo, compatibili con la versione Flutter in
// tutte e due le direzioni: un backup fatto qui si importa là, e viceversa.

/** Le preferenze che viaggiano nel backup (vedi exportBackup in backup.dart). */
export interface PreferenzeBackup {
  leggi(): Record<string, unknown>
  ripristina(preferenze: Record<string, unknown>): void
}

/** Preferenze dell'app, in localStorage. */
export const preferenzeLocali: PreferenzeBackup = {
  leggi() {
    const fogli = leggiPref(PREF.pianoTurniFogli)
    return {
      [PREF.pianoTurniUrl]: leggiStringa(PREF.pianoTurniUrl),
      // L'archivio dei fogli va nel JSON come oggetto, non come stringa JSON
      // annidata, così il backup resta leggibile a occhio.
      [PREF.pianoTurniFogli]: typeof fogli === 'string' ? decodificaOggetto(fogli) : {},
      [PREF.pianoTurniUltimaRicerca]: leggiStringa(PREF.pianoTurniUltimaRicerca),
      [PREF.toolsAttivi]: leggiListaStringhe(PREF.toolsAttivi),
      [PREF.toolsConosciuti]: leggiListaStringhe(PREF.toolsConosciuti),
      [PREF.backendUrl]: leggiStringa(PREF.backendUrl),
      [PREF.syncFogliAttivo]: leggiBool(PREF.syncFogliAttivo),
      [PREF.paginaPrincipale]: leggiStringa(PREF.paginaPrincipale),
      [PREF.attivitaStatisticheAttive]: leggiBool(PREF.attivitaStatisticheAttive),
      [PREF.pianoTurniInNavbar]: leggiBool(PREF.pianoTurniInNavbar),
      [PREF.modalitaChiara]: leggiBool(PREF.modalitaChiara),
    }
  },
  ripristina(p) {
    // Stesse regole della versione Flutter: si scrive solo ciò che c'è ed è
    // valido, niente cancellazioni. Stringhe vuote scartate; liste vuote e
    // `false` invece sono scelte esplicite dell'utente e si ripristinano.
    // L'indirizzo del backend no (a differenza di Flutter): con un backup
    // preparato da altri il token, e al login la password, andrebbero al
    // server scritto nel file. Resta quello impostato su questo dispositivo.
    for (const chiave of [PREF.pianoTurniUrl, PREF.pianoTurniUltimaRicerca, PREF.paginaPrincipale]) {
      const v = p[chiave]
      if (typeof v === 'string' && v !== '') scriviPref(chiave, v)
    }
    const fogli = p[PREF.pianoTurniFogli]
    if (typeof fogli === 'object' && fogli !== null && !Array.isArray(fogli) && Object.keys(fogli).length > 0) {
      // In shared_preferences l'archivio è una stringa JSON: resta così.
      scriviPref(PREF.pianoTurniFogli, JSON.stringify(fogli))
    }
    for (const chiave of [PREF.toolsAttivi, PREF.toolsConosciuti]) {
      const v = p[chiave]
      if (Array.isArray(v) && v.every((e) => typeof e === 'string')) scriviPref(chiave, v)
    }
    for (const chiave of [
      PREF.syncFogliAttivo,
      PREF.attivitaStatisticheAttive,
      PREF.pianoTurniInNavbar,
      PREF.modalitaChiara,
    ]) {
      const v = p[chiave]
      if (typeof v === 'boolean') scriviPref(chiave, v)
    }
  },
}

function decodificaOggetto(testo: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(testo)
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {} // archivio rovinato: il backup esce senza, non è un errore
  }
}

/** Il backup completo, come testo JSON indentato. */
export async function esportaBackup(db: Db, preferenze = preferenzeLocali): Promise<string> {
  const payload: Record<string, unknown> = {
    version: VERSIONE_BACKUP,
    exportedAt: new Date().toISOString(),
  }
  for (const tabella of TABELLE_BACKUP) {
    payload[tabella] = await db.query(`SELECT * FROM ${tabella}`)
  }
  payload.preferenze = preferenze.leggi()
  return JSON.stringify(payload, null, 2)
}

/** Racchiude un nome di colonna tra virgolette, per usarlo in una query. */
const identificatore = (nome: string) => `"${nome.replaceAll('"', '""')}"`

/**
 * Importa un backup: SOSTITUISCE tutti i dati (come nella versione Flutter).
 * Restituisce il messaggio di esito da mostrare all'utente.
 */
export async function importaBackup(db: Db, testo: string, preferenze = preferenzeLocali): Promise<string> {
  const letto = leggiBackup(testo)
  if (!letto.ok) return letto.messaggio
  // L'import svuota le tabelle prima di scrivere: un file senza nessuna
  // tabella, o con una tabella rovinata ("turni": {}), cancellava quei dati
  // e diceva "Import completato". Meglio non toccare niente.
  if (letto.tabelleNonValide.length > 0) {
    return `File rovinato: ${letto.tabelleNonValide.join(', ')} non ${letto.tabelleNonValide.length === 1 ? 'è un elenco' : 'sono elenchi'} di righe. Nessun dato modificato.`
  }
  if (TABELLE_BACKUP.every((t) => letto.tabelle[t] === undefined)) {
    return 'Il file non contiene dati di AmbuTurni da importare. Nessun dato modificato.'
  }

  // Colonne vere di ogni tabella: una riga con una colonna che qui non
  // esiste (file di un'altra versione o modificato a mano) viene scartata e
  // contata, come fa l'INSERT della versione Flutter. Serve anche a non
  // mettere in una query nomi di colonna presi dal file senza controllo.
  const colonne = new Map<string, Set<string>>()
  for (const tabella of TABELLE_BACKUP) {
    const info = await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${tabella}')`)
    colonne.set(tabella, new Set(info.map((c) => c.name)))
  }

  const istruzioni: Istruzione[] = []
  for (const tabella of ORDINE_SVUOTAMENTO) {
    if (TENUTE_SE_ASSENTI.has(tabella) && letto.tabelle[tabella] === undefined) continue
    istruzioni.push({ sql: `DELETE FROM ${tabella}` })
  }
  let scartate = 0
  for (const tabella of TABELLE_BACKUP) {
    for (const riga of letto.tabelle[tabella] ?? []) {
      const istruzione = insertRiga(tabella, riga, colonne.get(tabella)!)
      if (istruzione === null) scartate++
      else istruzioni.push(istruzione)
    }
  }

  // Le foreign key si spengono FUORI dalla transazione (dentro, per SQLite,
  // il PRAGMA non fa niente): così l'import è un vero ripristino, anche con
  // riferimenti rotti che c'erano già nel database di origine.
  // Le righe entrano con INSERT diretti: numeri progressivi e contatori dei
  // servizi si ricalcolano dai dati veri, come dopo l'import in Flutter. Nella
  // stessa transazione: prima, un errore qui mostrava come fallito un import
  // già scritto.
  istruzioni.push(...ricalcolaNumerazioni(), ricalcolaNumServizi())
  await db.exec('PRAGMA foreign_keys = OFF')
  try {
    const esito = await db.blocco(istruzioni, { tolleraErrori: true })
    scartate += esito.errori.length
    for (const errore of esito.errori) console.warn('[import] riga scartata:', errore)
  } finally {
    await db.exec('PRAGMA foreign_keys = ON')
  }

  if (letto.preferenze !== null) preferenze.ripristina(letto.preferenze)

  const avviso = scartate === 0 ? '' : ` Attenzione: ${scartate} righe non valide scartate (dettagli nella console).`
  return `Import completato. Dati del ${letto.esportatoIl ?? '?'} ripristinati.${avviso}`
}

/** L'INSERT di una riga del backup, o null se la riga non si può inserire. */
function insertRiga(tabella: string, riga: RigaBackup, colonneValide: Set<string>): Istruzione | null {
  if (typeof riga !== 'object' || riga === null || Array.isArray(riga)) return null
  const nomi = Object.keys(riga)
  if (nomi.length === 0 || nomi.some((n) => !colonneValide.has(n))) return null
  const valori: Valore[] = []
  for (const nome of nomi) {
    const v = riga[nome]
    if (v === null || typeof v === 'string' || typeof v === 'number') valori.push(v)
    else if (typeof v === 'boolean') valori.push(v ? 1 : 0)
    else return null // oggetti o liste annidate: non sono valori di colonna
  }
  return {
    sql: `INSERT INTO ${tabella} (${nomi.map(identificatore).join(', ')}) VALUES (${nomi.map(() => '?').join(', ')})`,
    params: valori,
  }
}

/**
 * Numero progressivo di turni e assistenze, per associazione: 1 alla riga più
 * vecchia (data, poi created_at). Come ricalcolaTutteLeNumerazioni in
 * Flutter tocca solo le righe di associazioni che esistono.
 */
function ricalcolaNumerazioni(): Istruzione[] {
  return ['turni', 'assistenze'].map((tabella) => ({
    sql: `UPDATE ${tabella} SET numero_progressivo = numerati.n
          FROM (
            SELECT id, ROW_NUMBER() OVER (PARTITION BY associazione_id ORDER BY data ASC, created_at ASC) AS n
            FROM ${tabella}
            WHERE associazione_id IN (SELECT id FROM associazioni)
          ) AS numerati
          WHERE numerati.id = ${tabella}.id`,
  }))
}

/** num_servizi di ogni turno contato dai servizi davvero presenti. */
function ricalcolaNumServizi(): Istruzione {
  return {
    sql: `UPDATE turni SET num_servizi = (SELECT COUNT(*) FROM servizi WHERE servizi.turno_id = turni.id)`,
  }
}

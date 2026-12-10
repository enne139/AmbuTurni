import { VERSIONE_DB } from './schema'

// Dati della versione Flutter web, letti dallo stesso dominio per portarli in
// questa versione senza passare da un backup. Flutter (sqflite_common_ffi_web,
// pacchetto Dart sqlite3 3.5.0, file lib/src/wasm/vfs/indexed_db.dart) salva
// il file SQLite in IndexedDB, nel database "sqflite_databases":
// - store "files": { name, length }, chiave numerica automatica;
// - store "blocks": pezzi da 4096 byte (Blob o ArrayBuffer), con chiave
//   [chiave del file, offset]. Anche l'ultimo pezzo è lungo 4096: conta
//   "length" del file.
// IndexedDB è legato al dominio e non al percorso: la versione Flutter (prima
// su "/", ora su "/v1/") e questa vedono lo stesso. Lo schema è lo stesso (v20), quindi il
// file si copia così com'è. Qui si legge soltanto: i dati di Flutter restano
// dove sono, come copia di sicurezza.

const IDB_FLUTTER = 'sqflite_databases'
const BLOCCO = 4096
/** Lo schema da cui parte questa versione (SCHEMA_V20 in schema.ts). */
const PRIMA_VERSIONE = 20

/**
 * Il database della versione Flutter, controllato e pronto da importare, o
 * null se in questo browser non c'è (o è vuoto). Lancia un errore se c'è ma
 * non si può usare.
 */
export async function leggiDatabaseFlutter(): Promise<Uint8Array | null> {
  const idb = await apriSenzaCreare()
  if (idb === null) return null
  try {
    if (!idb.objectStoreNames.contains('files') || !idb.objectStoreNames.contains('blocks')) return null
    const tx = idb.transaction(['files', 'blocks'], 'readonly')
    const file = await trovaFile(tx.objectStore('files'))
    if (file === null) return null
    // Journal non vuoto: Flutter ha una transazione a metà (aperta in
    // un'altra scheda mentre scrive, o chiusa durante una scrittura). Il file
    // principale da solo potrebbe essere incoerente: meglio non copiarlo.
    if (file.journal) {
      throw new Error('ha una scrittura a metà: apri una volta la versione precedente, aspetta che carichi e chiudila, poi riprova')
    }
    // Chiavi e valori nella stessa transazione; i Blob si leggono dopo, perché
    // un'attesa fuori da IndexedDB chiuderebbe la transazione.
    const intervallo = IDBKeyRange.bound([file.chiave, 0], [file.chiave, Number.MAX_SAFE_INTEGER])
    const blocchi = tx.objectStore('blocks')
    const [chiavi, valori] = await Promise.all([
      richiesta(blocchi.getAllKeys(intervallo)),
      richiesta(blocchi.getAll(intervallo)),
    ])
    const pezzi = await Promise.all(
      valori.map(async (v: unknown, i) => ({
        offset: Number((chiavi[i] as unknown[])[1]),
        dati: v instanceof Blob ? await v.arrayBuffer() : (v as ArrayBuffer),
      })),
    )
    const dati = ricomponiFile(file.lunghezza, pezzi)
    controllaDatabase(dati)
    return dati
  } finally {
    idb.close()
  }
}

/** true se in questo browser c'è un database della versione Flutter con dei dati. */
export async function esisteDatabaseFlutter(): Promise<boolean> {
  const idb = await apriSenzaCreare()
  if (idb === null) return false
  try {
    if (!idb.objectStoreNames.contains('files')) return false
    return (await trovaFile(idb.transaction('files', 'readonly').objectStore('files'))) !== null
  } finally {
    idb.close()
  }
}

/**
 * Rimette insieme il file dai pezzi. I pezzi oltre la fine si saltano: le
 * versioni vecchie del pacchetto Dart a volte ne lasciavano in coda.
 */
export function ricomponiFile(lunghezza: number, pezzi: { offset: number; dati: ArrayBuffer | Uint8Array }[]): Uint8Array {
  const file = new Uint8Array(lunghezza)
  for (const { offset, dati } of pezzi) {
    if (offset >= lunghezza) continue
    const byte = dati instanceof Uint8Array ? dati : new Uint8Array(dati)
    file.set(byte.subarray(0, Math.min(BLOCCO, lunghezza - offset)), offset)
  }
  return file
}

/**
 * Controlla che sia un database SQLite con uno schema che questa versione sa
 * aprire. La versione dello schema (PRAGMA user_version) sta nei 4 byte
 * dall'offset 60 dell'intestazione, in big endian.
 */
export function controllaDatabase(dati: Uint8Array): void {
  const intestazione = String.fromCharCode(...dati.subarray(0, 16))
  if (dati.length < 100 || intestazione !== 'SQLite format 3\0') {
    throw new Error('non è un database SQLite')
  }
  const versione = new DataView(dati.buffer, dati.byteOffset, dati.byteLength).getUint32(60)
  if (versione < PRIMA_VERSIONE) {
    throw new Error(`ha lo schema v${versione}: apri una volta la versione precedente, così si aggiorna, poi riprova`)
  }
  if (versione > VERSIONE_DB) {
    throw new Error(`ha lo schema v${versione}, questa app arriva alla v${VERSIONE_DB}`)
  }
}

/**
 * Apre il database IndexedDB di Flutter senza mai crearlo: se non c'è,
 * l'apertura lo creerebbe vuoto (versione 1, senza store), e la versione
 * Flutter, aprendolo dopo, non creerebbe più i suoi store.
 */
async function apriSenzaCreare(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null
  if (typeof indexedDB.databases === 'function') {
    const elenco = await indexedDB.databases()
    if (!elenco.some((d) => d.name === IDB_FLUTTER)) return null
  }
  return new Promise((risolvi, rifiuta) => {
    const apertura = indexedDB.open(IDB_FLUTTER)
    let nuovo = false
    // Arriva qui solo se il database non esisteva: annullare la transazione
    // di creazione lo lascia inesistente.
    apertura.onupgradeneeded = () => {
      nuovo = true
      apertura.transaction?.abort()
    }
    apertura.onsuccess = () => risolvi(apertura.result)
    apertura.onerror = (evento) => {
      if (!nuovo) return rifiuta(apertura.error ?? new Error('IndexedDB non si apre'))
      evento.preventDefault()
      risolvi(null)
    }
  })
}

/**
 * Il file del database Flutter nello store "files", se c'è e non è vuoto, e
 * se accanto c'è un journal non vuoto (file "-journal": Flutter sul web non
 * usa WAL).
 */
async function trovaFile(
  files: IDBObjectStore,
): Promise<{ chiave: IDBValidKey; lunghezza: number; journal: boolean } | null> {
  const [chiavi, valori] = await Promise.all([richiesta(files.getAllKeys()), richiesta(files.getAll())])
  const lunghezzaDi = (nome: string) => {
    // Il nome è il percorso passato a sqflite, con o senza "/" davanti.
    const i = valori.findIndex((v: { name?: unknown }) => v?.name === `/${nome}` || v?.name === nome)
    return i < 0 ? null : { i, lunghezza: Number((valori[i] as { length?: unknown }).length) || 0 }
  }
  const db = lunghezzaDi('ambulanza_turni.db')
  if (db === null || db.lunghezza === 0) return null
  const journal = lunghezzaDi('ambulanza_turni.db-journal')
  return { chiave: chiavi[db.i], lunghezza: db.lunghezza, journal: (journal?.lunghezza ?? 0) > 0 }
}

function richiesta<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((risolvi, rifiuta) => {
    r.onsuccess = () => risolvi(r.result)
    r.onerror = () => rifiuta(r.error)
  })
}

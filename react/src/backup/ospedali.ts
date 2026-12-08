import { upsertOspedali } from '../dati/helpers'
import type { Db } from '../db/tipi'
import { timestampFile } from './formato'

// Esportazione e importazione della sola anagrafica ospedali
// (exportOspedali/importOspedali in lib/db/backup.dart).

/** File JSON portabile con nome, indirizzo e coordinate di tutti gli ospedali. */
export async function esportaOspedali(db: Db): Promise<{ contenuto: string; nome: string }> {
  const righe = await db.query('SELECT nome, via, citta, lat, lng, regione FROM ospedali ORDER BY nome ASC')
  return { contenuto: JSON.stringify({ ospedali: righe }, null, 2), nome: `ambuturni_ospedali_${timestampFile()}.json` }
}

/**
 * Importa un file di ospedali (anche un backup completo, che ha la chiave
 * "ospedali"). Non distruttivo: upsert per nome, il resto resta com'è.
 * Niente geocoding qui, per non mandare a Nominatim una raffica di
 * richieste. Restituisce il messaggio di esito.
 */
export async function importaOspedali(db: Db, testo: string): Promise<string> {
  let payload: unknown
  try {
    payload = JSON.parse(testo)
  } catch {
    return 'File non valido (JSON malformato).'
  }
  let righe: unknown[]
  if (Array.isArray(payload)) righe = payload
  else if (typeof payload === 'object' && payload !== null && Array.isArray((payload as { ospedali?: unknown }).ospedali)) {
    righe = (payload as { ospedali: unknown[] }).ospedali
  } else return 'File non valido: non contiene un elenco di ospedali.'
  const r = await upsertOspedali(db, righe)
  const avviso = r.scartati === 0 ? '' : ` (${r.scartati} righe scartate: nome mancante o formato non valido)`
  return `Import completato: ${r.creati} nuovi, ${r.aggiornati} aggiornati.${avviso}`
}

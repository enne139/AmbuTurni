import type { Db, Istruzione, Riga, Valore } from '../db/tipi'
import {
  campoDaRiga,
  campoSpeciale,
  convertiDa,
  opzioniInJson,
  stessoValoreCampo,
  valorePerso,
  type CampoServizio,
} from './campi'
import {
  assistenzaDaRiga,
  CAMPI_EQUIPAGGIO,
  decodificaCampi,
  materialeUsatoDaRiga,
  ospedaleDaRiga,
  servizioDaRiga,
  turnoDaRiga,
  type Assistenza,
  type Associazione,
  type Materiale,
  type MaterialeUsato,
  type Ospedale,
  type Persona,
  type Servizio,
  type Tessera,
  type TipologiaTurno,
  type Turno,
} from './modelli'

// Tutte le funzioni CRUD, come lib/db/helpers.dart. Ricevono il database come
// primo parametro: nell'app è `db` di client.ts, nei test uno in memoria.

/** UUID v4. crypto.randomUUID esiste solo in un contesto sicuro (https). */
export function nuovoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** ISO 8601 UTC, come _now() in Flutter. */
const adesso = () => new Date().toISOString()

/** Sfugge % e _ per LIKE, da usare con ESCAPE '\'. */
const sfuggiLike = (q: string) => q.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')

/**
 * Nome di colonna tra virgolette. Oggi le chiavi arrivano solo da questo
 * file, ma un nome preso da altrove (un file importato) non deve poter
 * cambiare la query.
 */
const col = (nome: string) => `"${nome.replaceAll('"', '""')}"`

/** UPDATE di una riga per id coi valori dati. */
function update(tabella: string, valori: Record<string, Valore>, id: string): Istruzione {
  const colonne = Object.keys(valori)
  return {
    sql: `UPDATE ${tabella} SET ${colonne.map((c) => `${col(c)} = ?`).join(', ')} WHERE id = ?`,
    params: [...colonne.map((c) => valori[c]), id],
  }
}

function insert(tabella: string, valori: Record<string, Valore>): Istruzione {
  const colonne = Object.keys(valori)
  return {
    sql: `INSERT INTO ${tabella} (${colonne.map(col).join(', ')}) VALUES (${colonne.map(() => '?').join(', ')})`,
    params: colonne.map((c) => valori[c]),
  }
}

/**
 * INSERT di [nuova], o UPDATE con [aggiorna] se l'id c'è già, in una sola
 * istruzione. Prima si controllava "esiste?" e poi si scriveva in due
 * passi: con un doppio tocco su Salva il secondo INSERT falliva per chiave
 * doppia. Non REPLACE: cancellerebbe la riga, e con lei a cascata i servizi
 * di un turno.
 */
function upsert(tabella: string, nuova: Record<string, Valore>, aggiorna: Record<string, Valore>): Istruzione {
  const colonne = Object.keys(nuova)
  const daAggiornare = Object.keys(aggiorna)
  return {
    sql: `INSERT INTO ${tabella} (${colonne.map(col).join(', ')}) VALUES (${colonne.map(() => '?').join(', ')})
          ON CONFLICT(id) DO UPDATE SET ${daAggiornare.map((c) => `${col(c)} = ?`).join(', ')}`,
    params: [...colonne.map((c) => nuova[c]), ...daAggiornare.map((c) => aggiorna[c])],
  }
}

/** Ordine per un elemento nuovo in fondo: il massimo più uno, non il conteggio (con buchi darebbe doppioni). */
async function prossimoOrdine(db: Db, tabella: string, dove = '', params: Valore[] = []): Promise<number> {
  const [{ n }] = await db.query<{ n: number | null }>(`SELECT MAX(ordine) + 1 AS n FROM ${tabella} ${dove}`, params)
  return n ?? 0
}

/**
 * Scambia due elementi vicini di un elenco ordinato, riscrivendo l'ordine di
 * tutti con la loro posizione. Scrivere solo i due indici non bastava: dopo
 * un'eliminazione (buchi) o un import (doppioni) lo scambio poteva non
 * cambiare niente di visibile.
 */
function riordina(tabella: string, ids: string[], da: number, a: number): Istruzione[] {
  const nuovi = [...ids]
  ;[nuovi[da], nuovi[a]] = [nuovi[a], nuovi[da]]
  return nuovi.map((id, i) => ({ sql: `UPDATE ${tabella} SET ordine = ? WHERE id = ?`, params: [i, id] }))
}

const esegui = (db: Db, i: Istruzione) => db.exec(i.sql, i.params)

// --- Anagrafiche ---------------------------------------------------------------

export async function getAssociazioni(db: Db): Promise<Associazione[]> {
  return db.query<Associazione>('SELECT id, nome, colore FROM associazioni ORDER BY nome ASC')
}

/** Crea (id null) o modifica un'associazione. */
export async function saveAssociazione(db: Db, nome: string, colore: string | null, id: string | null = null): Promise<string> {
  const ora = adesso()
  if (id === null) {
    const nuovo = nuovoId()
    await esegui(db, insert('associazioni', { id: nuovo, nome, colore, created_at: ora, updated_at: ora, is_synced: 0 }))
    return nuovo
  }
  await esegui(db, update('associazioni', { nome, colore, updated_at: ora, is_synced: 0 }, id))
  return id
}

export const deleteAssociazione = (db: Db, id: string) => db.exec('DELETE FROM associazioni WHERE id = ?', [id])

export async function getPersone(db: Db): Promise<Persona[]> {
  return db.query<Persona>('SELECT id, nome, cognome FROM persone ORDER BY cognome ASC, nome ASC')
}

/** Restituisce l'id: i selettori che creano al volo lo usano per scegliere la voce nuova. */
export async function savePersona(db: Db, cognome: string, nome: string, id: string | null = null): Promise<string> {
  const ora = adesso()
  if (id === null) {
    const nuovo = nuovoId()
    await esegui(db, insert('persone', { id: nuovo, cognome, nome, created_at: ora, updated_at: ora, is_synced: 0 }))
    return nuovo
  }
  await esegui(db, update('persone', { cognome, nome, updated_at: ora, is_synced: 0 }, id))
  return id
}

export const deletePersona = (db: Db, id: string) => db.exec('DELETE FROM persone WHERE id = ?', [id])

export async function getOspedali(db: Db): Promise<Ospedale[]> {
  return (await db.query('SELECT * FROM ospedali ORDER BY nome ASC')).map(ospedaleDaRiga)
}

/**
 * Crea o modifica un ospedale. Non tocca coordinate e regione (vedi
 * aggiornaGeocodingOspedale): cambiare solo il nome non deve cancellarle.
 */
export async function saveOspedale(
  db: Db,
  dati: { nome: string; citta: string | null; via: string | null },
  id: string | null = null,
): Promise<string> {
  const ora = adesso()
  if (id === null) {
    const nuovo = nuovoId()
    await esegui(db, insert('ospedali', { id: nuovo, ...dati, created_at: ora, updated_at: ora, is_synced: 0 }))
    return nuovo
  }
  await esegui(db, update('ospedali', { ...dati, updated_at: ora, is_synced: 0 }, id))
  return id
}

/** Scrive solo i valori passati: un aggiornamento parziale non azzera gli altri. */
export async function aggiornaGeocodingOspedale(
  db: Db,
  id: string,
  { lat, lng, regione }: { lat?: number | null; lng?: number | null; regione?: string | null },
): Promise<void> {
  const valori: Record<string, Valore> = { updated_at: adesso(), is_synced: 0 }
  if (lat != null) valori.lat = lat
  if (lng != null) valori.lng = lng
  if (regione != null) valori.regione = regione
  if (Object.keys(valori).length === 2) return
  await esegui(db, update('ospedali', valori, id))
}

/**
 * Upsert per nome (import da file e download dal backend). In aggiornamento
 * via e città si scrivono solo se la riga in arrivo le ha: non si cancella un
 * indirizzo inserito a mano. Tutto in una transazione.
 */
export async function upsertOspedali(db: Db, righe: unknown[]): Promise<{ creati: number; aggiornati: number; scartati: number }> {
  const esistenti = new Map<string, { id: string; via: string | null; citta: string | null }>()
  for (const r of await getOspedali(db)) esistenti.set(r.nome, { id: r.id, via: r.via, citta: r.citta })
  let creati = 0
  let aggiornati = 0
  let scartati = 0
  const istruzioni: Istruzione[] = []
  const pulito = (v: unknown) => (typeof v === 'string' ? v.trim() : null)
  for (const riga of righe) {
    if (typeof riga !== 'object' || riga === null || Array.isArray(riga)) {
      scartati++
      continue
    }
    const r = riga as Record<string, unknown>
    const nome = pulito(r.nome)
    if (!nome) {
      scartati++
      continue
    }
    const via = pulito(r.via) || null
    const citta = pulito(r.citta) || null
    const regione = pulito(r.regione) || null
    const lat = typeof r.lat === 'number' ? r.lat : null
    const lng = typeof r.lng === 'number' ? r.lng : null
    const ora = adesso()
    const esistente = esistenti.get(nome)
    let id: string
    if (esistente) {
      id = esistente.id
      istruzioni.push(
        update('ospedali', { nome, citta: citta ?? esistente.citta, via: via ?? esistente.via, updated_at: ora, is_synced: 0 }, id),
      )
      aggiornati++
    } else {
      id = nuovoId()
      istruzioni.push(insert('ospedali', { id, nome, citta, via, created_at: ora, updated_at: ora, is_synced: 0 }))
      creati++
    }
    // Una riga doppia più avanti nello stesso elenco trova già l'id.
    esistenti.set(nome, { id, via: via ?? esistente?.via ?? null, citta: citta ?? esistente?.citta ?? null })
    if ((lat !== null && lng !== null) || regione) {
      const valori: Record<string, Valore> = { updated_at: ora, is_synced: 0 }
      if (lat !== null) valori.lat = lat
      if (lng !== null) valori.lng = lng
      if (regione) valori.regione = regione
      istruzioni.push(update('ospedali', valori, id))
    }
  }
  await db.blocco(istruzioni)
  return { creati, aggiornati, scartati }
}

export const deleteOspedale = (db: Db, id: string) => db.exec('DELETE FROM ospedali WHERE id = ?', [id])

export async function getTipologieTurno(db: Db): Promise<TipologiaTurno[]> {
  return db.query<TipologiaTurno>('SELECT id, nome, ordine, colore FROM tipologie_turno ORDER BY ordine ASC, nome ASC')
}

/** Crea (in fondo all'ordine) o modifica una tipologia. Le tipologie non si eliminano. */
export async function saveTipologiaTurno(db: Db, nome: string, colore: string | null, id: string | null = null): Promise<void> {
  const ora = adesso()
  if (id === null) {
    const ordine = await prossimoOrdine(db, 'tipologie_turno')
    await esegui(db, insert('tipologie_turno', { id: nuovoId(), nome, ordine, colore, created_at: ora, updated_at: ora, is_synced: 0 }))
  } else {
    await esegui(db, update('tipologie_turno', { nome, colore, updated_at: ora, is_synced: 0 }, id))
  }
}

/** Scambia l'ordine di due tipologie vicine. */
export async function spostaTipologia(db: Db, da: number, a: number): Promise<void> {
  const lista = await getTipologieTurno(db)
  if (da < 0 || da >= lista.length || a < 0 || a >= lista.length) return
  await db.blocco(riordina('tipologie_turno', lista.map((t) => t.id), da, a))
}

// --- Conteggi delle anagrafiche (contatore accanto a ogni voce) ----------------

/**
 * Per ogni persona, in quante righe di [tabella] compare: unpivot dei dieci
 * posti con UNION ALL e COUNT(DISTINCT id), così chi ha due ruoli nello
 * stesso turno conta una volta.
 */
async function contaPerEquipaggio(db: Db, tabella: 'turni' | 'assistenze'): Promise<Map<string, number>> {
  const unpivot = CAMPI_EQUIPAGGIO.map((c) => `SELECT id, ${c} AS persona_id FROM ${tabella}`).join(' UNION ALL ')
  const righe = await db.query<{ persona_id: string; cnt: number }>(
    `SELECT persona_id, COUNT(DISTINCT id) AS cnt FROM (${unpivot}) WHERE persona_id IS NOT NULL GROUP BY persona_id`,
  )
  return new Map(righe.map((r) => [r.persona_id, r.cnt]))
}

export async function contaOccorrenzePersone(db: Db): Promise<Map<string, number>> {
  const risultato = await contaPerEquipaggio(db, 'turni')
  for (const [id, n] of await contaPerEquipaggio(db, 'assistenze')) risultato.set(id, (risultato.get(id) ?? 0) + n)
  return risultato
}

/** Turni (non servizi) in cui compare ogni ospedale. */
export async function contaOccorrenzeOspedali(db: Db): Promise<Map<string, number>> {
  const righe = await db.query<{ ospedale_id: string; cnt: number }>(
    'SELECT ospedale_id, COUNT(DISTINCT turno_id) AS cnt FROM servizi WHERE ospedale_id IS NOT NULL GROUP BY ospedale_id',
  )
  return new Map(righe.map((r) => [r.ospedale_id, r.cnt]))
}

export async function contaOccorrenzeAssociazioni(db: Db): Promise<Map<string, number>> {
  const risultato = new Map<string, number>()
  for (const tabella of ['turni', 'assistenze']) {
    const righe = await db.query<{ associazione_id: string; cnt: number }>(
      `SELECT associazione_id, COUNT(*) AS cnt FROM ${tabella} WHERE associazione_id IS NOT NULL GROUP BY associazione_id`,
    )
    for (const r of righe) risultato.set(r.associazione_id, (risultato.get(r.associazione_id) ?? 0) + r.cnt)
  }
  return risultato
}

/**
 * Turni in cui compare ogni tipologia. Conta SQLite con json_each, invece di
 * rileggere e decodificare in JavaScript la colonna di tutti i turni a ogni
 * modifica. Il CASE salta le liste rovinate (json_each su un testo non
 * valido farebbe fallire tutta la query), come faceva decodificaListaId.
 */
export async function contaOccorrenzeTipologie(db: Db): Promise<Map<string, number>> {
  const righe = await db.query<{ id: string; cnt: number }>(
    `SELECT j.value AS id, COUNT(DISTINCT t.id) AS cnt
     FROM turni t, json_each(CASE WHEN json_valid(t.tipologie) AND json_type(t.tipologie) = 'array' THEN t.tipologie ELSE '[]' END) j
     WHERE j.type = 'text'
     GROUP BY j.value`,
  )
  return new Map(righe.map((r) => [r.id, r.cnt]))
}

// --- Turni ---------------------------------------------------------------------

const SELECT_TURNI = `SELECT t.*, a.nome AS associazione_nome, a.colore AS associazione_colore
  FROM turni t LEFT JOIN associazioni a ON a.id = t.associazione_id`

/**
 * Turni dal più recente. Con [ricerca] filtra su orario, note e descrizione
 * dei servizi (il JOIN sui servizi solo in quel caso, per non duplicare righe).
 */
export async function getTurni(db: Db, filtri: { associazioneId?: string | null; ricerca?: string | null } = {}): Promise<Turno[]> {
  const condizioni: string[] = []
  const params: Valore[] = []
  if (filtri.associazioneId) {
    condizioni.push('t.associazione_id = ?')
    params.push(filtri.associazioneId)
  }
  const q = filtri.ricerca?.trim()
  if (q) {
    condizioni.push("(t.orario LIKE ? ESCAPE '\\' OR t.note LIKE ? ESCAPE '\\' OR s.descrizione LIKE ? ESCAPE '\\')")
    const p = `%${sfuggiLike(q)}%`
    params.push(p, p, p)
  }
  const sql = `SELECT ${q ? 'DISTINCT ' : ''}t.*, a.nome AS associazione_nome, a.colore AS associazione_colore
    FROM turni t LEFT JOIN associazioni a ON a.id = t.associazione_id
    ${q ? 'LEFT JOIN servizi s ON s.turno_id = t.id' : ''}
    ${condizioni.length ? `WHERE ${condizioni.join(' AND ')}` : ''}
    ORDER BY t.data DESC, t.created_at DESC`
  return (await db.query(sql, params)).map(turnoDaRiga)
}

const condizionePersona = (alias: string) => CAMPI_EQUIPAGGIO.map((c) => `${alias}.${c} = ?`).join(' OR ')

export async function getTurniPerPersona(db: Db, personaId: string): Promise<Turno[]> {
  const righe = await db.query(
    `${SELECT_TURNI} WHERE ${condizionePersona('t')} ORDER BY t.data DESC, t.created_at DESC`,
    CAMPI_EQUIPAGGIO.map(() => personaId),
  )
  return righe.map(turnoDaRiga)
}

export async function getTurniPerOspedale(db: Db, ospedaleId: string): Promise<Turno[]> {
  const righe = await db.query(
    `SELECT DISTINCT t.*, a.nome AS associazione_nome, a.colore AS associazione_colore
     FROM turni t LEFT JOIN associazioni a ON a.id = t.associazione_id
     INNER JOIN servizi s ON s.turno_id = t.id
     WHERE s.ospedale_id = ? ORDER BY t.data DESC, t.created_at DESC`,
    [ospedaleId],
  )
  return righe.map(turnoDaRiga)
}

export async function getTurnoById(db: Db, id: string): Promise<Turno | null> {
  const righe = await db.query(`${SELECT_TURNI} WHERE t.id = ?`, [id])
  return righe.length ? turnoDaRiga(righe[0]) : null
}

function valoriAttivita(a: Assistenza): Record<string, Valore> {
  return {
    associazione_id: a.associazione_id,
    numero_progressivo: a.numero_progressivo,
    data: a.data,
    ore: a.ore,
    orario: a.orario,
    note: a.note,
    ...Object.fromEntries(CAMPI_EQUIPAGGIO.map((c) => [c, a[c]])),
  }
}

/**
 * Ricalcola numero_progressivo delle righe di un'associazione: 1 alla più
 * vecchia (data, poi created_at).
 */
function ricalcolaNumerazione(tabella: 'turni' | 'assistenze', associazioneId: string | null): Istruzione[] {
  if (associazioneId === null) return []
  return [
    {
      sql: `UPDATE ${tabella} SET numero_progressivo = numerati.n
            FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY data ASC, created_at ASC) AS n
                  FROM ${tabella} WHERE associazione_id = ?) AS numerati
            WHERE numerati.id = ${tabella}.id`,
      params: [associazioneId],
    },
  ]
}

/**
 * Salva un turno (INSERT se nuovo, UPDATE se esiste: un REPLACE cancellerebbe
 * i servizi a cascata) e rinumera l'associazione, anche quella di provenienza
 * se il turno ha cambiato associazione. num_servizi non si tocca qui.
 */
export async function saveTurno(db: Db, turno: Turno): Promise<void> {
  const ora = adesso()
  const esistente = await db.query<{ associazione_id: string | null }>('SELECT associazione_id FROM turni WHERE id = ?', [turno.id])
  const valori: Record<string, Valore> = {
    ...valoriAttivita(turno),
    tipologie: JSON.stringify(turno.tipologie),
    cambio_meta: turno.cambio_meta ? 1 : 0,
    updated_at: ora,
    is_synced: 0,
  }
  const istruzioni: Istruzione[] = [
    upsert('turni', { id: turno.id, ...valori, num_servizi: turno.num_servizi, created_at: turno.created_at ?? ora }, valori),
    ...ricalcolaNumerazione('turni', turno.associazione_id),
  ]
  const vecchia = esistente[0]?.associazione_id ?? null
  if (vecchia !== null && vecchia !== turno.associazione_id) istruzioni.push(...ricalcolaNumerazione('turni', vecchia))
  await db.blocco(istruzioni)
}

/** Elimina un turno (i servizi vanno via a cascata) e rinumera l'associazione. */
export async function deleteTurno(db: Db, id: string): Promise<void> {
  const righe = await db.query<{ associazione_id: string | null }>('SELECT associazione_id FROM turni WHERE id = ?', [id])
  await db.blocco([{ sql: 'DELETE FROM turni WHERE id = ?', params: [id] }, ...ricalcolaNumerazione('turni', righe[0]?.associazione_id ?? null)])
}

// --- Servizi -------------------------------------------------------------------

export async function getServizi(db: Db, turnoId: string): Promise<Servizio[]> {
  const righe = await db.query(
    `SELECT s.*, o.nome AS ospedale_nome, o.citta AS ospedale_citta
     FROM servizi s LEFT JOIN ospedali o ON o.id = s.ospedale_id
     WHERE s.turno_id = ? ORDER BY s.ordine ASC`,
    [turnoId],
  )
  return righe.map(servizioDaRiga)
}

const aggiornaNumServizi = (turnoId: string): Istruzione => ({
  sql: 'UPDATE turni SET num_servizi = (SELECT COUNT(*) FROM servizi WHERE turno_id = ?) WHERE id = ?',
  params: [turnoId, turnoId],
})

/** Salva un servizio e aggiorna il contatore del turno. */
export async function saveServizio(db: Db, s: Servizio): Promise<void> {
  const ora = adesso()
  const valori: Record<string, Valore> = {
    turno_id: s.turno_id,
    codice_chiamata: s.codice_chiamata,
    codice_uscita: s.codice_uscita,
    ospedale_id: s.ospedale_id,
    descrizione: s.descrizione,
    ordine: s.ordine,
    campi: JSON.stringify(s.campi),
    updated_at: ora,
    is_synced: 0,
  }
  // Un servizio nuovo va in fondo: l'ordine si calcola qui e non arriva dalla
  // schermata (il numero di servizi dava doppioni dopo un'eliminazione).
  const esiste = (await db.query('SELECT id FROM servizi WHERE id = ?', [s.id])).length > 0
  const ordine = esiste ? s.ordine : await prossimoOrdine(db, 'servizi', 'WHERE turno_id = ?', [s.turno_id])
  await db.blocco([
    upsert('servizi', { id: s.id, ...valori, ordine, created_at: ora }, valori),
    aggiornaNumServizi(s.turno_id),
  ])
}

export async function deleteServizio(db: Db, id: string, turnoId: string): Promise<void> {
  await db.blocco([{ sql: 'DELETE FROM servizi WHERE id = ?', params: [id] }, aggiornaNumServizi(turnoId)])
}

/** Scambia l'ordine di due servizi vicini. */
export async function spostaServizio(db: Db, turnoId: string, da: number, a: number): Promise<void> {
  const servizi = await getServizi(db, turnoId)
  if (da < 0 || da >= servizi.length || a < 0 || a >= servizi.length) return
  await db.blocco(riordina('servizi', servizi.map((x) => x.id), da, a))
}

// --- Campi personalizzati dei servizi -------------------------------------------

export async function getCampiServizio(db: Db): Promise<CampoServizio[]> {
  return (await db.query('SELECT * FROM campi_servizio ORDER BY ordine ASC, nome ASC')).map(campoDaRiga)
}

/**
 * Servizi che hanno un valore per [campoId], con la mappa dei campi
 * decodificata e il testo letto (per aggiornaValori). Il filtro lo fa
 * SQLite: prima si decodificavano in JavaScript tutti i servizi con almeno
 * un campo. Il CASE salta i JSON rovinati, che decodificaCampi ignorava.
 */
async function serviziConValore(db: Db, campoId: string): Promise<{ id: string; testo: string; campi: Record<string, unknown> }[]> {
  const percorso = `$."${campoId.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
  const righe = await db.query<{ id: string; campi: string }>(
    'SELECT id, campi FROM servizi WHERE CASE WHEN json_valid(campi) THEN json_type(campi, ?) END IS NOT NULL',
    [percorso],
  )
  return righe.map((r) => ({ id: r.id, testo: r.campi, campi: decodificaCampi(r.campi) })).filter((s) => campoId in s.campi)
}

/**
 * Sostituisce nei servizi il valore del campo (null = togliere), solo dove
 * cambia. Ogni UPDATE scrive solo se il servizio è ancora quello letto
 * (`AND campi = ?`): tra la lettura e la scrittura l'app può salvare un
 * servizio, e prima la conversione riscriveva il JSON vecchio cancellando
 * il valore appena salvato.
 */
async function aggiornaValori(db: Db, campoId: string, nuovoValore: (v: unknown) => unknown): Promise<Istruzione[]> {
  const ora = adesso()
  const istruzioni: Istruzione[] = []
  for (const s of await serviziConValore(db, campoId)) {
    const vecchio = s.campi[campoId]
    const nuovo = nuovoValore(vecchio)
    if (stessoValoreCampo(nuovo, vecchio)) continue
    if (nuovo === null || nuovo === undefined) delete s.campi[campoId]
    else s.campi[campoId] = nuovo
    istruzioni.push({
      sql: 'UPDATE servizi SET campi = ?, updated_at = ? WHERE id = ? AND campi = ?',
      params: [JSON.stringify(s.campi), ora, s.id, s.testo],
    })
  }
  return istruzioni
}

function valoriCampo(c: CampoServizio): Record<string, Valore> {
  return { nome: c.nome, tipo: c.tipo, opzioni: opzioniInJson(c.opzioni), visibile: c.visibile ? 1 : 0 }
}

/**
 * Crea (in fondo) o modifica un campo. In modifica i valori dei servizi che
 * non valgono più vengono convertiti o tolti nella stessa transazione: il
 * modulo chiede conferma prima, con contaValoriNonPiuValidi.
 */
export async function saveCampoServizio(db: Db, campo: CampoServizio): Promise<void> {
  const ora = adesso()
  const righe = await db.query('SELECT * FROM campi_servizio WHERE id = ?', [campo.id])
  if (righe.length === 0) {
    const ordine = await prossimoOrdine(db, 'campi_servizio')
    await esegui(db, insert('campi_servizio', { id: campo.id, ...valoriCampo(campo), ordine, created_at: ora, updated_at: ora }))
    return
  }
  const vecchio = campoDaRiga(righe[0])
  await db.blocco([
    update('campi_servizio', { ...valoriCampo(campo), updated_at: ora }, campo.id),
    ...(await aggiornaValori(db, campo.id, (v) => convertiDa(campo, vecchio, v))),
  ])
}

/** Salva una lista già unita (import da file), ordine compreso; i valori non si toccano. */
export async function salvaListaCampiServizio(db: Db, campi: CampoServizio[]): Promise<void> {
  const ora = adesso()
  const esistenti = new Set((await db.query<{ id: string }>('SELECT id FROM campi_servizio')).map((r) => r.id))
  await db.blocco(
    campi.map((c) =>
      esistenti.has(c.id)
        ? update('campi_servizio', { ...valoriCampo(c), ordine: c.ordine, updated_at: ora }, c.id)
        : insert('campi_servizio', { id: c.id, ...valoriCampo(c), ordine: c.ordine, created_at: ora, updated_at: ora }),
    ),
  )
}

export async function setCampoServizioVisibile(db: Db, id: string, visibile: boolean): Promise<void> {
  await esegui(db, update('campi_servizio', { visibile: visibile ? 1 : 0, updated_at: adesso() }, id))
}

/** Elimina un campo e il suo valore da tutti i servizi. Lo speciale non si elimina. */
export async function deleteCampoServizio(db: Db, id: string): Promise<void> {
  const righe = await db.query<{ tipo: string }>('SELECT tipo FROM campi_servizio WHERE id = ?', [id])
  if (righe.length && campoSpeciale(righe[0])) throw new Error('Il campo sesso ed età non si elimina: si può nascondere.')
  await db.blocco([{ sql: 'DELETE FROM campi_servizio WHERE id = ?', params: [id] }, ...(await aggiornaValori(db, id, () => null))])
}

/**
 * Scambia due campi vicini. Prima riassegna a tutti l'indice attuale: dopo un
 * import gli `ordine` possono avere buchi o doppioni.
 */
export async function spostaCampoServizio(db: Db, da: number, a: number): Promise<void> {
  const lista = await getCampiServizio(db)
  if (da < 0 || da >= lista.length || a < 0 || a >= lista.length) return
  await db.blocco(
    lista.map((c, i) => ({ sql: 'UPDATE campi_servizio SET ordine = ? WHERE id = ?', params: [i === da ? a : i === a ? da : i, c.id] })),
  )
}

export async function contaServiziConCampo(db: Db, campoId: string): Promise<number> {
  return (await serviziConValore(db, campoId)).length
}

/** Quanti servizi perderebbero (in tutto o in parte) il valore salvando [campo]. */
export async function contaValoriNonPiuValidi(db: Db, campo: CampoServizio): Promise<number> {
  const righe = await db.query('SELECT * FROM campi_servizio WHERE id = ?', [campo.id])
  const vecchio = righe.length ? campoDaRiga(righe[0]) : campo
  return (await serviziConValore(db, campo.id)).filter((s) => {
    const v = s.campi[campo.id]
    return valorePerso(v, convertiDa(campo, vecchio, v))
  }).length
}

// --- Tessere -------------------------------------------------------------------

export async function getTessere(db: Db): Promise<Tessera[]> {
  return db.query<Tessera>('SELECT id, nome, valore, tipo, note FROM tessere ORDER BY nome ASC')
}

export async function saveTessera(db: Db, t: Tessera): Promise<void> {
  const ora = adesso()
  const valori = { nome: t.nome, valore: t.valore, tipo: t.tipo, note: t.note, updated_at: ora }
  const esiste = (await db.query('SELECT id FROM tessere WHERE id = ?', [t.id])).length > 0
  await esegui(db, esiste ? update('tessere', valori, t.id) : insert('tessere', { id: t.id, ...valori, created_at: ora }))
}

export const deleteTessera = (db: Db, id: string) => db.exec('DELETE FROM tessere WHERE id = ?', [id])

// --- Assistenze ----------------------------------------------------------------

const SELECT_ASSISTENZE = `SELECT a.*, ass.nome AS associazione_nome, ass.colore AS associazione_colore
  FROM assistenze a LEFT JOIN associazioni ass ON ass.id = a.associazione_id`

export async function getAssistenze(
  db: Db,
  filtri: { associazioneId?: string | null; ricerca?: string | null } = {},
): Promise<Assistenza[]> {
  const condizioni: string[] = []
  const params: Valore[] = []
  if (filtri.associazioneId) {
    condizioni.push('a.associazione_id = ?')
    params.push(filtri.associazioneId)
  }
  const q = filtri.ricerca?.trim()
  if (q) {
    condizioni.push("(a.orario LIKE ? ESCAPE '\\' OR a.note LIKE ? ESCAPE '\\')")
    const p = `%${sfuggiLike(q)}%`
    params.push(p, p)
  }
  const righe = await db.query(
    `${SELECT_ASSISTENZE} ${condizioni.length ? `WHERE ${condizioni.join(' AND ')}` : ''} ORDER BY a.data DESC, a.created_at DESC`,
    params,
  )
  return righe.map(assistenzaDaRiga)
}

export async function getAssistenzePerPersona(db: Db, personaId: string): Promise<Assistenza[]> {
  const righe = await db.query(
    `${SELECT_ASSISTENZE} WHERE ${condizionePersona('a')} ORDER BY a.data DESC, a.created_at DESC`,
    CAMPI_EQUIPAGGIO.map(() => personaId),
  )
  return righe.map(assistenzaDaRiga)
}

export async function getAssistenzaById(db: Db, id: string): Promise<Assistenza | null> {
  const righe = await db.query(`${SELECT_ASSISTENZE} WHERE a.id = ?`, [id])
  return righe.length ? assistenzaDaRiga(righe[0]) : null
}

export async function saveAssistenza(db: Db, a: Assistenza): Promise<void> {
  const ora = adesso()
  const esistente = await db.query<{ associazione_id: string | null }>('SELECT associazione_id FROM assistenze WHERE id = ?', [a.id])
  const valori: Record<string, Valore> = { ...valoriAttivita(a), updated_at: ora, is_synced: 0 }
  const istruzioni: Istruzione[] = [
    upsert('assistenze', { id: a.id, ...valori, created_at: a.created_at ?? ora }, valori),
    ...ricalcolaNumerazione('assistenze', a.associazione_id),
  ]
  const vecchia = esistente[0]?.associazione_id ?? null
  if (vecchia !== null && vecchia !== a.associazione_id) istruzioni.push(...ricalcolaNumerazione('assistenze', vecchia))
  await db.blocco(istruzioni)
}

export async function deleteAssistenza(db: Db, id: string): Promise<void> {
  const righe = await db.query<{ associazione_id: string | null }>('SELECT associazione_id FROM assistenze WHERE id = ?', [id])
  await db.blocco([
    { sql: 'DELETE FROM assistenze WHERE id = ?', params: [id] },
    ...ricalcolaNumerazione('assistenze', righe[0]?.associazione_id ?? null),
  ])
}

// --- Materiali usati ------------------------------------------------------------

export async function getMateriali(db: Db): Promise<Materiale[]> {
  return db.query<Materiale>('SELECT id, nome FROM materiali ORDER BY nome ASC')
}

export async function saveMateriale(db: Db, nome: string, id: string | null = null): Promise<string> {
  const ora = adesso()
  if (id === null) {
    const nuovo = nuovoId()
    await esegui(db, insert('materiali', { id: nuovo, nome, created_at: ora, updated_at: ora, is_synced: 0 }))
    return nuovo
  }
  await esegui(db, update('materiali', { nome, updated_at: ora, is_synced: 0 }, id))
  return id
}

/** Elimina dal catalogo; gli utilizzi collegati vanno via a cascata. */
export const deleteMateriale = (db: Db, id: string) => db.exec('DELETE FROM materiali WHERE id = ?', [id])

/** Upsert per nome (senza maiuscole) del catalogo scaricato dal backend. */
export async function upsertMateriali(db: Db, righe: unknown[]): Promise<{ creati: number; scartati: number }> {
  const esistenti = new Set((await getMateriali(db)).map((m) => m.nome.toLowerCase()))
  let creati = 0
  let scartati = 0
  const istruzioni: Istruzione[] = []
  for (const riga of righe) {
    const grezzo = typeof riga === 'string' ? riga : typeof riga === 'object' && riga !== null ? (riga as Record<string, unknown>).nome : null
    const nome = typeof grezzo === 'string' ? grezzo.trim() : ''
    if (nome === '') {
      scartati++
      continue
    }
    if (esistenti.has(nome.toLowerCase())) continue
    const ora = adesso()
    istruzioni.push(insert('materiali', { id: nuovoId(), nome, created_at: ora, updated_at: ora, is_synced: 0 }))
    esistenti.add(nome.toLowerCase())
    creati++
  }
  await db.blocco(istruzioni)
  return { creati, scartati }
}

export async function getMaterialiUsati(db: Db): Promise<MaterialeUsato[]> {
  const righe = await db.query(
    `SELECT mu.*, m.nome AS materiale_nome FROM materiali_usati mu
     LEFT JOIN materiali m ON m.id = mu.materiale_id ORDER BY mu.created_at DESC`,
  )
  return righe.map(materialeUsatoDaRiga)
}

/**
 * Aggiunge [delta] alla quantità (minimo 1). Il conto lo fa SQLite sul valore
 * salvato: prima la schermata scriveva "quantità mostrata + 1", e due tocchi
 * su + prima del ricaricamento scrivevano lo stesso numero.
 */
export async function variaQuantitaMaterialeUsato(db: Db, id: string, delta: number): Promise<void> {
  await db.exec('UPDATE materiali_usati SET quantita = MAX(1, quantita + ?), updated_at = ?, is_synced = 0 WHERE id = ?', [
    delta,
    adesso(),
    id,
  ])
}

export async function saveMaterialeUsato(db: Db, m: MaterialeUsato): Promise<void> {
  const ora = adesso()
  const valori: Record<string, Valore> = {
    materiale_id: m.materiale_id,
    quantita: m.quantita,
    unita: m.unita,
    posizione: m.posizione,
    mezzo: m.mezzo,
    note: m.note,
    updated_at: ora,
    is_synced: 0,
  }
  const esiste = (await db.query('SELECT id FROM materiali_usati WHERE id = ?', [m.id])).length > 0
  // Un nuovo utilizzo prende created_at adesso: NULL lo metterebbe in fondo
  // alla lista ordinata "dal più recente".
  await esegui(db, esiste ? update('materiali_usati', valori, m.id) : insert('materiali_usati', { id: m.id, ...valori, created_at: m.created_at ?? ora }))
}

/** Niente storico: un materiale ripristinato si elimina. */
export const deleteMaterialeUsato = (db: Db, id: string) => db.exec('DELETE FROM materiali_usati WHERE id = ?', [id])

export async function segnaMaterialiRipristinati(db: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await db.blocco(ids.map((id) => ({ sql: 'DELETE FROM materiali_usati WHERE id = ?', params: [id] })))
}

// --- Statistiche ---------------------------------------------------------------

export interface Statistiche {
  totTurni: number
  totServizi: number
  oreTurni: number
  totAssistenze: number
  oreAssistenze: number
}

export async function getStatistiche(db: Db, associazioneId: string | null = null): Promise<Statistiche> {
  const where = associazioneId ? 'WHERE associazione_id = ?' : ''
  const params = associazioneId ? [associazioneId] : []
  const [t] = await db.query<{ cnt: number; ore: number }>(`SELECT COUNT(*) AS cnt, COALESCE(SUM(ore), 0) AS ore FROM turni ${where}`, params)
  const [s] = await db.query<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM servizi s LEFT JOIN turni t ON t.id = s.turno_id ${where}`, params)
  const [a] = await db.query<{ cnt: number; ore: number }>(`SELECT COUNT(*) AS cnt, COALESCE(SUM(ore), 0) AS ore FROM assistenze ${where}`, params)
  return { totTurni: t.cnt, oreTurni: t.ore, totServizi: s.cnt, totAssistenze: a.cnt, oreAssistenze: a.ore }
}

/** Righe grezze di una tabella (export leggibile, CSV). */
export const righe = (db: Db, sql: string, params: Valore[] = []): Promise<Riga[]> => db.query(sql, params)

import { campoSpeciale, coloreLibero, TIPI_CAMPO, TIPO, tipoConOpzioni, type CampoServizio, type OpzioneCampo } from '../dati/campi'
import { getCampiServizio, nuovoId, salvaListaCampiServizio } from '../dati/helpers'
import type { Db } from '../db/tipi'
import { timestampFile } from './formato'

// Condividere la lista dei campi personalizzati con un file
// (lib/utils/campi_condivisi.dart): si esporta, un'altra persona la
// importa e la unisce alla sua. Stesso formato della versione Flutter.

/** Distingue una lista di campi da un altro JSON (un backup, gli ospedali...). */
export const FORMATO_CAMPI = 'ambuturni_campi_servizio'

/** La lista come file JSON, nell'ordine scelto. Gli id servono a riconoscere i campi già presenti. */
export function campiInJson(campi: CampoServizio[], adesso = new Date()): string {
  const ordinati = [...campi].sort((a, b) => a.ordine - b.ordine)
  return JSON.stringify(
    {
      formato: FORMATO_CAMPI,
      versione: 1,
      esportatoIl: adesso.toISOString(),
      campi: ordinati.map((c) => ({
        id: c.id,
        nome: c.nome,
        tipo: c.tipo,
        visibile: c.visibile,
        opzioni: c.opzioni.map((o) => (o.colore ? { id: o.id, nome: o.nome, colore: o.colore } : { id: o.id, nome: o.nome })),
      })),
    },
    null,
    2,
  )
}

const eMappa = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Una voce del file come campo, o null se manca qualcosa di essenziale. */
function campoDaMappa(m: Record<string, unknown>): CampoServizio | null {
  const { nome, tipo } = m
  if (typeof nome !== 'string' || !nome.trim()) return null
  if (typeof tipo !== 'string' || !(TIPI_CAMPO.includes(tipo) || tipo === TIPO.sessoEta)) return null
  // Le opzioni sono una lista (file di "Esporta") o una stringa JSON (riga di un backup).
  let grezze: unknown = m.opzioni
  if (typeof grezze === 'string') {
    try {
      grezze = JSON.parse(grezze)
    } catch {
      grezze = null
    }
  }
  const opzioni: OpzioneCampo[] = []
  if (Array.isArray(grezze)) {
    for (const o of grezze) {
      if (eMappa(o) && typeof o.id === 'string' && typeof o.nome === 'string' && o.nome.trim()) {
        opzioni.push({ id: o.id, nome: o.nome.trim(), colore: typeof o.colore === 'string' ? o.colore : null })
      }
    }
  }
  const { visibile, id } = m
  return {
    id: typeof id === 'string' && id ? id : nuovoId(),
    nome: nome.trim(),
    tipo,
    opzioni: tipoConOpzioni(tipo) ? opzioni : [],
    visibile: typeof visibile === 'boolean' ? visibile : typeof visibile === 'number' ? visibile !== 0 : true,
    ordine: 0,
  }
}

/**
 * Legge la lista dal file di "Esporta" o da un backup completo (tabella
 * `campi_servizio`). Le voci rovinate si saltano e si contano; lancia se il
 * file non contiene proprio una lista di campi.
 */
export function campiDaJson(testo: string): { campi: CampoServizio[]; scartati: number } {
  let payload: unknown
  try {
    payload = JSON.parse(testo)
  } catch {
    throw new Error('File non valido (JSON malformato).')
  }
  const sbagliato = new Error('Il file non contiene una lista di campi.')
  if (!eMappa(payload)) throw sbagliato
  if (payload.formato != null && payload.formato !== FORMATO_CAMPI) throw sbagliato
  const lista = payload.campi ?? payload.campi_servizio
  if (!Array.isArray(lista)) throw sbagliato
  const campi: CampoServizio[] = []
  let scartati = 0
  for (const voce of lista) {
    const c = eMappa(voce) ? campoDaMappa(voce) : null
    if (c) campi.push({ ...c, ordine: campi.length })
    else scartati++
  }
  return { campi, scartati }
}

export interface EsitoUnioneCampi {
  campi: CampoServizio[]
  aggiornati: number
  nuovi: number
  /** Stesso nome di un campo del dispositivo ma tipo incompatibile: unirli farebbe perdere i valori. */
  saltati: string[]
}

/**
 * Un tipo può diventare l'altro senza perdere valori: stesso tipo, tendina e
 * colori (stessi id), combo e combo con ricerca (tutte e due liste di id).
 */
function tipiCompatibili(da: string, a: string): boolean {
  const coppia = new Set([da, a])
  const dentro = (ammessi: string[]) => [...coppia].every((t) => ammessi.includes(t))
  return da === a || dentro([TIPO.tendina, TIPO.colori]) || dentro([TIPO.combo, TIPO.comboRicerca])
}

/**
 * Unisce la lista del file a quella del dispositivo (scelta dell'utente:
 * unire, non sostituire). Nessun valore salvato nei servizi può andare perso:
 * - un campo si riconosce per id, poi per nome; lo speciale anche dal tipo;
 * - di un campo riconosciuto restano l'id e i valori che il file non ha;
 *   nome, tipo, visibilità e valori del file vincono;
 * - un campo con lo stesso nome ma tipo incompatibile non si tocca.
 * L'ordine diventa quello del file, coi campi solo del dispositivo dopo.
 */
export function unisciCampi(locali: CampoServizio[], daFile: CampoServizio[], palette: string[] = ['#757575']): EsitoUnioneCampi {
  const usati = new Set<string>()
  const risultato: CampoServizio[] = []
  const saltati: string[] = []
  let aggiornati = 0
  let nuovi = 0
  const trova = (f: CampoServizio) =>
    locali.find((l) => !usati.has(l.id) && l.id === f.id) ??
    locali.find(
      (l) => !usati.has(l.id) && ((campoSpeciale(f) && campoSpeciale(l)) || l.nome.toLowerCase() === f.nome.toLowerCase()),
    )
  const idLocali = new Set(locali.map((l) => l.id))
  for (const f of daFile) {
    const l = trova(f)
    if (l && (campoSpeciale(l) !== campoSpeciale(f) || !tipiCompatibili(l.tipo, f.tipo))) {
      saltati.push(f.nome)
      continue // il campo del dispositivo resta com'è, fra quelli solo locali
    }
    if (l) {
      usati.add(l.id)
      aggiornati++
      risultato.push({
        id: l.id,
        nome: campoSpeciale(l) ? l.nome : f.nome,
        tipo: f.tipo,
        opzioni: unisciOpzioni(l.opzioni, f.opzioni, f.tipo, palette),
        visibile: f.visibile,
        ordine: 0,
      })
    } else {
      // Un id già usato da un altro campo del dispositivo si cambia, per non sovrascriverlo.
      nuovi++
      risultato.push({
        id: idLocali.has(f.id) ? nuovoId() : f.id,
        nome: f.nome,
        tipo: f.tipo,
        opzioni: unisciOpzioni([], f.opzioni, f.tipo, palette),
        visibile: f.visibile,
        ordine: 0,
      })
    }
  }
  for (const l of locali) if (!usati.has(l.id)) risultato.push(l)
  return { campi: risultato.map((c, i) => ({ ...c, ordine: i })), aggiornati, nuovi, saltati }
}

/** Valori del file (riconosciuti per id o nome, tenendo l'id locale), poi quelli solo locali. */
function unisciOpzioni(locali: OpzioneCampo[], daFile: OpzioneCampo[], tipo: string, palette: string[]): OpzioneCampo[] {
  if (!tipoConOpzioni(tipo)) return []
  const colori = tipo === TIPO.colori
  const usati = new Set<string>()
  const risultato: OpzioneCampo[] = []
  const trova = (f: OpzioneCampo) =>
    locali.find((l) => !usati.has(l.id) && l.id === f.id) ??
    locali.find((l) => !usati.has(l.id) && l.nome.toLowerCase() === f.nome.toLowerCase())
  const idLocali = new Set(locali.map((l) => l.id))
  for (const f of daFile) {
    const l = trova(f)
    if (l) usati.add(l.id)
    const id = l?.id ?? (idLocali.has(f.id) ? nuovoId() : f.id)
    if (risultato.some((o) => o.nome.toLowerCase() === f.nome.toLowerCase())) continue // doppione nel file
    risultato.push({ id, nome: f.nome, colore: colori ? (f.colore ?? l?.colore ?? coloreLibero(risultato.map((o) => o.colore), palette)) : null })
  }
  for (const l of locali) {
    if (usati.has(l.id)) continue
    risultato.push({ id: l.id, nome: l.nome, colore: colori ? (l.colore ?? coloreLibero(risultato.map((o) => o.colore), palette)) : null })
  }
  return risultato
}

export async function esportaCampiServizio(db: Db): Promise<{ contenuto: string; nome: string }> {
  return { contenuto: campiInJson(await getCampiServizio(db)), nome: `ambuturni_campi_${timestampFile()}.json` }
}

/**
 * Importa e unisce senza chiedere conferma: per come è fatta l'unione nessun
 * valore va perso. La palette dei colori la passa la schermata: il backup
 * non dipende dal tema dell'interfaccia.
 */
export async function importaCampiServizio(db: Db, testo: string, palette: string[]): Promise<string> {
  let letti: { campi: CampoServizio[]; scartati: number }
  try {
    letti = campiDaJson(testo)
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
  if (letti.campi.length === 0) return 'Il file non contiene nessun campo da importare.'
  const esito = unisciCampi(await getCampiServizio(db), letti.campi, palette)
  await salvaListaCampiServizio(db, esito.campi)
  const parti = [
    ...(esito.aggiornati > 0 ? [`${esito.aggiornati} aggiornati`] : []),
    ...(esito.nuovi > 0 ? [`${esito.nuovi} nuovi`] : []),
  ]
  const saltati = esito.saltati.length ? ` Non importati perché qui hanno un tipo diverso: ${esito.saltati.join(', ')}.` : ''
  const scartati = letti.scartati ? ` ${letti.scartati} voci del file non valide.` : ''
  return `Campi importati: ${parti.length ? parti.join(', ') : 'nessuna modifica'}.${saltati}${scartati}`
}

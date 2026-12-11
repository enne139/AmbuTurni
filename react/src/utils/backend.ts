import { pulito } from './format'
import { backendUrl } from './prefs'

// Client del backend condiviso (backend/, Go), come lib/utils/backend_api.dart.
// Un'unica istanza centrale: ospedali, fogli del piano turni, materiali,
// mezzi, account e contenuti riservati. Le funzioni lanciano ErroreBackend
// con un messaggio già pronto da mostrare.

export class ErroreBackend extends Error {}
/** 401 su una chiamata autenticata: il chiamante fa logout invece di mostrare un errore. */
export class NonAutorizzato extends ErroreBackend {}
/** 404: per i materiali condivisi vuol dire che qualcuno li ha già ripristinati. */
export class NonTrovato extends ErroreBackend {}

/** Messaggio leggibile per qualunque errore di una chiamata. */
export function messaggioErroreBackend(e: unknown): string {
  if (e instanceof ErroreBackend) return e.message
  if (e instanceof DOMException && e.name === 'TimeoutError') return 'Il server non risponde (timeout).'
  return `Impossibile contattare il server. (${e instanceof Error ? e.message : String(e)})`
}

/**
 * Indirizzo accettabile per il server: https, oppure http solo per un server
 * sullo stesso computer (prove in sviluppo). In chiaro password e token
 * viaggerebbero leggibili da chiunque sulla stessa rete.
 */
export function indirizzoSicuro(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:') return true
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  } catch {
    return false
  }
}

/** Senza schema si assume https; niente barre finali, per attaccare il percorso. */
export function normalizzaUrl(url: string): string {
  let u = url.trim()
  if (!u) return u
  if (!u.startsWith('http://') && !u.startsWith('https://')) u = `https://${u}`
  return u.replace(/\/+$/, '')
}

const TIMEOUT = 20_000
// Più corto: serve solo al pulsante "verifica", che non deve far aspettare.
const TIMEOUT_VERIFICA = 8_000
// Più lungo per i file (PDF dei comunicati): su rete lenta un PDF di
// qualche MB non arrivava nei 20 secondi delle altre chiamate.
const TIMEOUT_FILE = 120_000

export interface EsitoLogin {
  token: string
  deveCambiarePassword: boolean
}

export class Backend {
  readonly base: string

  constructor(base: string = backendUrl()) {
    this.base = normalizzaUrl(base)
  }

  private async chiama(percorso: string, opzioni: { metodo?: string; token?: string; corpo?: unknown; timeout?: number } = {}): Promise<Response> {
    const headers: Record<string, string> = {}
    if (opzioni.token) headers.Authorization = `Bearer ${opzioni.token}`
    if (opzioni.corpo !== undefined) headers['Content-Type'] = 'application/json'
    const resp = await fetch(`${this.base}${percorso}`, {
      method: opzioni.metodo ?? 'GET',
      headers,
      body: opzioni.corpo === undefined ? undefined : JSON.stringify(opzioni.corpo),
      signal: AbortSignal.timeout(opzioni.timeout ?? TIMEOUT),
    })
    if (!resp.ok) await lanciaErrore(resp)
    return resp
  }

  private async json(percorso: string, opzioni?: Parameters<Backend['chiama']>[1]): Promise<unknown> {
    const resp = await this.chiama(percorso, opzioni)
    try {
      return (await resp.json()) as unknown
    } catch {
      // Per esempio la pagina d'errore di un proxy con stato 200.
      throw new ErroreBackend('Risposta del server non valida (formato inatteso).')
    }
  }

  private async lista(percorso: string, token?: string): Promise<unknown[]> {
    const v = await this.json(percorso, { token })
    if (!Array.isArray(v)) throw new ErroreBackend('Risposta del server non riconosciuta.')
    return v
  }

  /** true se il server risponde; non lancia mai. */
  async verificaConnessione(): Promise<boolean> {
    try {
      const r = await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(TIMEOUT_VERIFICA) })
      return r.status === 200
    } catch {
      return false
    }
  }

  /** Ospedali filtrati per città o regione (la città vince se ci sono tutte e due). */
  async getOspedali(filtro: { citta?: string; regione?: string } = {}): Promise<Record<string, unknown>[]> {
    const q = new URLSearchParams()
    if (filtro.citta?.trim()) q.set('citta', filtro.citta.trim())
    if (filtro.regione?.trim()) q.set('regione', filtro.regione.trim())
    const s = q.toString()
    return soloOggetti(await this.lista(`/api/ospedali${s ? `?${s}` : ''}`))
  }

  async getCitta(): Promise<string[]> {
    return (await this.lista('/api/citta')).filter((v): v is string => typeof v === 'string')
  }

  async getRegioni(): Promise<string[]> {
    return (await this.lista('/api/regioni')).filter((v): v is string => typeof v === 'string')
  }

  /**
   * Link ai fogli mensili del piano turni: chiave ("aaaa-mm") -> url. Serve
   * un account: i fogli hanno nomi e turni dei volontari.
   */
  async getFogli(token: string): Promise<Record<string, string>> {
    const fogli: Record<string, string> = {}
    for (const r of soloOggetti(await this.lista('/api/fogli', token))) {
      if (typeof r.chiave === 'string' && typeof r.url === 'string') fogli[r.chiave] = r.url
    }
    return fogli
  }

  async getMateriali(): Promise<Record<string, unknown>[]> {
    return soloOggetti(await this.lista('/api/materiali'))
  }

  async getMezzi(): Promise<string[]> {
    return nomiMezzi(await this.lista('/api/mezzi'))
  }

  async getMaterialiCondivisi(token: string): Promise<MaterialeCondiviso[]> {
    return soloOggetti(await this.lista('/api/materiali-usati', token))
      .map(materialeCondivisoDaJson)
      .filter((m): m is MaterialeCondiviso => m !== null)
  }

  async creaMaterialeCondiviso(token: string, dati: DatiMaterialeCondiviso): Promise<MaterialeCondiviso> {
    return condivisoDaRisposta(await this.json('/api/materiali-usati', { metodo: 'POST', token, corpo: dati }))
  }

  async aggiornaMaterialeCondiviso(token: string, id: string, dati: DatiMaterialeCondiviso): Promise<MaterialeCondiviso> {
    return condivisoDaRisposta(
      await this.json(`/api/materiali-usati/${encodeURIComponent(id)}`, { metodo: 'PUT', token, corpo: dati }),
    )
  }

  /** Variazione come delta: due tocchi contemporanei si sommano invece di sovrascriversi. */
  async variaQuantitaMaterialeCondiviso(token: string, id: string, delta: number): Promise<MaterialeCondiviso> {
    return condivisoDaRisposta(
      await this.json(`/api/materiali-usati/${encodeURIComponent(id)}/quantita`, {
        metodo: 'POST',
        token,
        corpo: { delta },
      }),
    )
  }

  /** Toglie esattamente gli id dati; restituisce quanti esistevano ancora. */
  async ripristinaMaterialiCondivisi(token: string, ids: string[]): Promise<number> {
    const v = await this.json('/api/materiali-usati/ripristina', { metodo: 'POST', token, corpo: { ids } })
    const n = isOggetto(v) ? v.eliminati : null
    return typeof n === 'number' ? Math.trunc(n) : 0
  }

  /** Link ai materiali di formazione; null se un admin non l'ha ancora impostato. */
  async getRepositoryFormazione(token: string): Promise<string | null> {
    const v = await this.json('/api/repository-formazione', { token })
    if (!isOggetto(v)) throw new ErroreBackend('Risposta del server non riconosciuta.')
    return typeof v.url === 'string' && v.url ? v.url : null
  }

  async loginUtente(username: string, password: string): Promise<EsitoLogin> {
    const v = await this.json('/api/utenti/login', { metodo: 'POST', corpo: { username, password } })
    if (!isOggetto(v) || typeof v.token !== 'string') throw new ErroreBackend('Risposta del server non riconosciuta.')
    return { token: v.token, deveCambiarePassword: v.deveCambiarePassword === true }
  }

  /**
   * Il token usato fin qui non vale più (il server lo lega alla password):
   * restituisce quello nuovo, o null se il server non l'ha mandato (un
   * backend di prima del 2026-12-10).
   */
  async cambiaPassword(token: string, passwordAttuale: string, passwordNuova: string): Promise<string | null> {
    const v = await this.json('/api/utenti/password', { metodo: 'PUT', token, corpo: { passwordAttuale, passwordNuova } })
    return isOggetto(v) && typeof v.token === 'string' && v.token ? v.token : null
  }

  async getComunicati(token: string): Promise<Record<string, unknown>[]> {
    return soloOggetti(await this.lista('/api/comunicati', token))
  }

  async getComunicatoFile(token: string, id: string): Promise<Blob> {
    return (await this.chiama(`/api/comunicati/${encodeURIComponent(id)}/file`, { token, timeout: TIMEOUT_FILE })).blob()
  }
}

async function lanciaErrore(resp: Response): Promise<never> {
  let dalServer: string | null = null
  try {
    const v: unknown = await resp.json()
    if (isOggetto(v) && typeof v.error === 'string') dalServer = v.error
  } catch {
    // Corpo non JSON (pagina d'errore del proxy): basta il codice.
  }
  const messaggio = `Errore del server (${resp.status})${dalServer ? `: ${dalServer}` : ''}.`
  if (resp.status === 401) throw new NonAutorizzato(messaggio)
  if (resp.status === 404) throw new NonTrovato(messaggio)
  throw new ErroreBackend(messaggio)
}

const isOggetto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const soloOggetti = (v: unknown[]) => v.filter(isOggetto)

// --- Materiali usati condivisi e mezzi (lib/utils/materiali_condivisi.dart) ---

/**
 * Un materiale usato condiviso. Il materiale è un nome, non un id: ogni
 * dispositivo ha id propri e i cataloghi si allineano solo per nome.
 */
export interface MaterialeCondiviso {
  id: string
  materiale: string
  quantita: number
  unita: string | null
  posizione: string | null
  mezzo: string | null
  note: string | null
  creatoDa: string
  createdAt: Date | null
}

export interface DatiMaterialeCondiviso {
  materiale: string
  quantita: number
  unita: string | null
  posizione: string | null
  mezzo: string | null
  note: string | null
}

/** Tollerante su campi strani; null solo se mancano id o materiale. */
function materialeCondivisoDaJson(m: Record<string, unknown>): MaterialeCondiviso | null {
  const { id, materiale, quantita, createdAt } = m
  if (typeof id !== 'string' || !id || typeof materiale !== 'string' || !materiale) return null
  const testo = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
  const data = typeof createdAt === 'string' ? new Date(createdAt) : null
  return {
    id,
    materiale,
    quantita: typeof quantita === 'number' && quantita >= 1 ? Math.trunc(quantita) : 1,
    unita: testo(m.unita),
    posizione: testo(m.posizione),
    mezzo: testo(m.mezzo),
    note: testo(m.note),
    creatoDa: typeof m.creatoDa === 'string' ? m.creatoDa : '',
    createdAt: data && !Number.isNaN(data.getTime()) ? data : null,
  }
}

function condivisoDaRisposta(v: unknown): MaterialeCondiviso {
  const m = isOggetto(v) ? materialeCondivisoDaJson(v) : null
  if (!m) throw new ErroreBackend('Risposta del server non riconosciuta.')
  return m
}

/** Campi vuoti come null: il corpo dice "nessuna unità", non "unità vuota". */
export function datiMaterialeCondiviso(d: DatiMaterialeCondiviso): DatiMaterialeCondiviso {
  return {
    materiale: d.materiale.trim(),
    quantita: d.quantita,
    unita: pulito(d.unita),
    posizione: pulito(d.posizione),
    mezzo: pulito(d.mezzo),
    note: pulito(d.note),
  }
}

/** Un mezzo è un numero a due cifre (stessa regola del backend, mezzi.go). */
export const nomeMezzoValido = (nome: string) => /^[0-9]{2}$/.test(nome)

/** Nomi validi, senza doppioni, in ordine (due cifre: alfabetico = numerico). */
function nomiMezzi(righe: unknown[]): string[] {
  const nomi = new Set<string>()
  for (const r of righe) {
    const nome = isOggetto(r) ? r.nome : r
    if (typeof nome === 'string' && nomeMezzoValido(nome.trim())) nomi.add(nome.trim())
  }
  return [...nomi].sort()
}

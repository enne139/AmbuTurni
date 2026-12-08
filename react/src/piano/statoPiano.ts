import { useSyncExternalStore } from 'react'
import { Backend } from '../utils/backend'
import { MESI } from '../utils/format'
import { leggiBool, leggiListaStringhe, leggiStringa, PREF, scriviPref } from '../utils/prefs'
import { parsePianoMensile, PianoMensile, RUOLI_PIANO, type RuoloPiano } from './pianoMensile'

// Stato del Piano turni fuori da React. In Flutter la schermata resta
// montata (IndexedStack) e il piano scaricato resta in memoria; qui le
// pagine si smontano a ogni cambio di scheda, quindi piano, giorno scelto e
// fogli stanno in questo modulo finché l'app resta aperta. Preferenze e
// cache sono quelle della versione Flutter (stesse chiavi, stesso formato).

export interface StatoPiano {
  /** Testo del campo link (anche quello del foglio aperto). */
  url: string
  piano: PianoMensile | null
  caricando: boolean
  errore: string | null
  /** Archivio dei fogli: chiave "aaaa-mm" (ordinabile), valore link. */
  fogli: Record<string, string>
  /** Tolti dall'utente: la sincronizzazione non li riporta indietro. */
  rimossi: string[]
  giorno: number
  /** Solo dal tentativo automatico alla prima apertura: spiega perché il modulo è vuoto. */
  messaggioPrimoAvvio: string | null
  ruoliEsclusi: RuoloPiano[]
  /** Ultima ricerca volontario: i suoi giorni di turno hanno un segnalino. */
  nomeCercato: string
}

let stato: StatoPiano = {
  url: '',
  piano: null,
  caricando: false,
  errore: null,
  fogli: {},
  rimossi: [],
  giorno: 1,
  messaggioPrimoAvvio: null,
  ruoliEsclusi: [],
  nomeCercato: '',
}
const ascoltatori = new Set<() => void>()
const imposta = (parte: Partial<StatoPiano>) => {
  stato = { ...stato, ...parte }
  ascoltatori.forEach((f) => f())
}

export function usePiano(): StatoPiano {
  return useSyncExternalStore(
    (f) => {
      ascoltatori.add(f)
      return () => ascoltatori.delete(f)
    },
    () => stato,
  )
}

export const formattaChiave = (anno: number, mese: number) => `${anno}-${String(mese).padStart(2, '0')}`
export const chiaveMese = (p: PianoMensile) => formattaChiave(p.anno, p.mese)
export function chiaveMeseOffset(p: PianoMensile, delta: number): string {
  const d = new Date(p.anno, p.mese - 1 + delta, 1)
  return formattaChiave(d.getFullYear(), d.getMonth() + 1)
}
const chiaveMeseCorrente = () => formattaChiave(new Date().getFullYear(), new Date().getMonth() + 1)

/** "2026-07" -> "Luglio 2026". */
export function etichettaMese(chiave: string): string {
  const [anno, mese] = chiave.split('-')
  const m = Number(mese)
  return anno && m >= 1 && m <= 12 ? `${MESI[m - 1]} ${anno}` : chiave
}

/** Id del foglio da un link Google Sheets, o dal solo id incollato. */
export function estraiSheetId(input: string): string | null {
  const m = /\/d\/([a-zA-Z0-9_-]+)/.exec(input)
  if (m) return m[1]
  return /^[a-zA-Z0-9_-]{25,}$/.test(input) ? input : null
}

/** Oggi se è il mese del piano, altrimenti il primo. */
function giornoIniziale(p: PianoMensile): number {
  const oggi = new Date()
  return oggi.getFullYear() === p.anno && oggi.getMonth() + 1 === p.mese ? oggi.getDate() : 1
}

// Cache "un piano per mese": nel browser Flutter la tiene nelle
// preferenze, e qui si usa la stessa chiave. Best effort: un errore (per
// esempio spazio finito) non blocca niente, si riscarica dalla rete.
const chiaveCache = (mese: string) => `piano_turni_cache_${mese}`
function leggiCache(mese: string): PianoMensile | null {
  try {
    const grezzo = leggiStringa(chiaveCache(mese))
    return grezzo ? PianoMensile.fromMap(JSON.parse(grezzo)) : null
  } catch {
    return null
  }
}
function salvaCache(mese: string, p: PianoMensile) {
  try {
    scriviPref(chiaveCache(mese), JSON.stringify(p.toMap()))
  } catch {
    // Cache solo acceleratore.
  }
}

const salvaFogli = () => scriviPref(PREF.pianoTurniFogli, JSON.stringify(stato.fogli))

/** Decodifica in un worker; dove non si può (test, browser vecchi) sul thread della pagina. */
function analizza(byte: ArrayBuffer): Promise<PianoMensile> {
  if (typeof Worker === 'undefined') return Promise.resolve(parsePianoMensile(new Uint8Array(byte)))
  return new Promise((risolvi, rifiuta) => {
    const worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ ok: true; piano: unknown } | { ok: false; errore: string }>) => {
      worker.terminate()
      if (e.data.ok) risolvi(PianoMensile.fromMap(e.data.piano))
      else rifiuta(new Error(e.data.errore))
    }
    worker.onerror = (e) => {
      worker.terminate()
      rifiuta(new Error(e.message || 'Decodifica del foglio non riuscita.'))
    }
    worker.postMessage(byte, [byte])
  })
}

/**
 * Scarica e decodifica il foglio. Con [silenzioso] il piano già a schermo
 * (dalla cache) resta finché non arrivano i dati nuovi, e un errore accende
 * solo l'avviso accanto al mese invece di svuotare la schermata.
 */
export async function carica(silenzioso = false): Promise<void> {
  const input = stato.url.trim()
  const id = estraiSheetId(input)
  if (!id) {
    imposta({ errore: 'Link non valido: incolla il link del foglio Google Sheets.' })
    return
  }
  imposta({ caricando: !silenzioso, errore: null, messaggioPrimoAvvio: null })
  try {
    // Come il tool HTML: l'export del foglio dà l'XLSX intero senza chiavi
    // API, se il foglio è condiviso con chi ha il link.
    const risposta = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { signal: AbortSignal.timeout(20_000) })
    if (!risposta.ok) {
      throw new Error(`Il server ha risposto ${risposta.status}: verifica che il foglio sia condiviso ("chiunque abbia il link").`)
    }
    const piano = await analizza(await risposta.arrayBuffer())
    const chiave = chiaveMese(piano)
    scriviPref(PREF.pianoTurniUrl, input)
    scriviPref(PREF.pianoTurniUltimoMese, chiave)
    salvaCache(chiave, piano)
    // Il campo è cambiato mentre si scaricava ("Cambia foglio" durante un
    // aggiornamento in sottofondo): non si sovrascrive quello che si sta scrivendo.
    if (stato.url.trim() !== input) return
    const stessoMese = stato.piano?.anno === piano.anno && stato.piano.mese === piano.mese
    imposta({
      piano,
      // Archiviato sotto il mese letto da B2: ricaricare lo stesso mese aggiorna la voce.
      fogli: { ...stato.fogli, [chiave]: input },
      // Aggiornamento in sottofondo dello stesso mese: il giorno guardato non cambia.
      giorno: silenzioso && stessoMese ? stato.giorno : giornoIniziale(piano),
    })
    salvaFogli()
  } catch (e) {
    const timeout = e instanceof DOMException && e.name === 'TimeoutError'
    const messaggio = e instanceof Error ? e.message : String(e)
    imposta({
      errore: timeout
        ? 'Il download del foglio è scaduto (timeout). Riprova.'
        : e instanceof TypeError
          ? `Caricamento fallito: ${messaggio}`
          : messaggio,
    })
  } finally {
    imposta({ caricando: false })
  }
}

/** Dalla cache subito, se c'è, e il download aggiorna in sottofondo. */
export async function apriFoglioSalvato(chiave: string): Promise<void> {
  const url = stato.fogli[chiave]
  if (!url) return
  imposta({ url })
  const inCache = leggiCache(chiave)
  if (inCache) {
    imposta({ piano: inCache, errore: null, giorno: giornoIniziale(inCache) })
    await carica(true)
  } else await carica()
}

/**
 * Aggiunge all'archivio i fogli pubblicati sul backend (pagina admin), solo
 * i mesi che mancano: un link già usato non viene mai sovrascritto. In
 * automatico è silenziosa; con [manuale] l'errore arriva a chi ha chiesto.
 */
export async function sincronizzaFogli(manuale = false): Promise<number> {
  if (!(leggiBool(PREF.syncFogliAttivo) ?? true)) return 0
  try {
    const remoti = await new Backend().getFogli()
    const nuovi = Object.fromEntries(Object.entries(remoti).filter(([k]) => !(k in stato.fogli) && !stato.rimossi.includes(k)))
    const quanti = Object.keys(nuovi).length
    if (quanti === 0) return 0
    imposta({ fogli: { ...stato.fogli, ...nuovi } })
    salvaFogli()
    return quanti
  } catch (e) {
    if (manuale) throw e
    return 0
  }
}

let avviato = false

/**
 * Prima apertura nella sessione: rilegge preferenze e cache. Con un link
 * già usato il piano in cache compare subito e si aggiorna in sottofondo;
 * senza, prima sincronizza i fogli e apre da solo quello del mese corrente.
 */
export async function avvia(): Promise<void> {
  if (avviato) return
  avviato = true
  // Ritorno sull'app: un foglio pubblicato nel frattempo arriva senza riavviare.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sincronizzaFogli()
  })
  let fogli: Record<string, string> = {}
  try {
    const letto: unknown = JSON.parse(leggiStringa(PREF.pianoTurniFogli) ?? '{}')
    if (letto && typeof letto === 'object') fogli = Object.fromEntries(Object.entries(letto).filter(([, v]) => typeof v === 'string')) as Record<string, string>
  } catch {
    // Archivio rovinato: si riparte vuoti.
  }
  const url = leggiStringa(PREF.pianoTurniUrl)
  imposta({
    fogli,
    rimossi: leggiListaStringhe(PREF.pianoTurniFogliRimossi) ?? [],
    nomeCercato: leggiStringa(PREF.pianoTurniUltimaRicerca) ?? '',
    ruoliEsclusi: (leggiListaStringhe(PREF.pianoTurniRuoliEsclusi) ?? []).filter((r): r is RuoloPiano => RUOLI_PIANO.includes(r as RuoloPiano)),
    url: url ?? '',
  })
  if (url) {
    const ultimo = leggiStringa(PREF.pianoTurniUltimoMese)
    const inCache = ultimo ? leggiCache(ultimo) : null
    if (inCache) {
      imposta({ piano: inCache, giorno: giornoIniziale(inCache) })
      await carica(true)
    } else await carica()
    void sincronizzaFogli()
    return
  }
  await sincronizzaFogli()
  const oggi = chiaveMeseCorrente()
  if (oggi in stato.fogli) await apriFoglioSalvato(oggi)
  else {
    // Server irraggiungibile o mese non ancora pubblicato: da qui non si
    // distinguono, un messaggio solo per i due casi.
    imposta({
      messaggioPrimoAvvio: `Nessun foglio trovato automaticamente per ${etichettaMese(oggi)}. Incolla qui il link, oppure riprova più tardi se l'associazione non l'ha ancora pubblicato.`,
    })
  }
}

export const setUrl = (url: string) => imposta({ url })
export const setGiorno = (giorno: number) => imposta({ giorno })

/** Campo svuotato: si arriva qui per incollare il foglio di un mese nuovo. */
export const cambiaFoglio = () => imposta({ url: '', piano: null })

/** Toglie solo il link salvato, non il foglio Google: niente conferma. */
export function eliminaFoglio(chiave: string) {
  const fogli = { ...stato.fogli }
  delete fogli[chiave]
  imposta({ fogli, rimossi: [...stato.rimossi, chiave] })
  salvaFogli()
  scriviPref(PREF.pianoTurniFogliRimossi, stato.rimossi)
  // Senza il link il piano non è più raggiungibile: la cache non serve.
  scriviPref(chiaveCache(chiave), null)
}

export function toggleRuolo(r: RuoloPiano) {
  const esclusi = stato.ruoliEsclusi.includes(r) ? stato.ruoliEsclusi.filter((x) => x !== r) : [...stato.ruoliEsclusi, r]
  imposta({ ruoliEsclusi: esclusi })
  scriviPref(PREF.pianoTurniRuoliEsclusi, esclusi)
}

/** Svuotare il campo di proposito dimentica anche la ricerca salvata. */
export function setNomeCercato(nome: string) {
  imposta({ nomeCercato: nome })
  scriviPref(PREF.pianoTurniUltimaRicerca, nome.trim() || null)
}

let ultimoNomeTutorial: string | null = null
/** Il cognome dal tutorial si applica una volta sola, non a ogni apertura della schermata. */
export function applicaNomeTutorial(nome: string | null) {
  if (!nome || nome === ultimoNomeTutorial) return
  ultimoNomeTutorial = nome
  imposta({ nomeCercato: nome })
}

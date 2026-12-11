import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storageFinto } from '../test/storageFinto'
import { PianoMensile } from './pianoMensile'
import { carica, chiaveMeseOffset, eliminaFoglio, estraiSheetId, etichettaMese, setUrl, sincronizzaFogli, usePiano } from './statoPiano'

// Lo stato del piano vive nel modulo: i test lo leggono con una sottoscrizione finta.
let ultimo: ReturnType<typeof usePiano> | null = null
vi.mock('react', async (originale) => ({
  ...(await originale<typeof import('react')>()),
  useSyncExternalStore: (_iscrivi: unknown, leggi: () => ReturnType<typeof usePiano>) => leggi(),
}))
// Fuori da un componente usePiano è una funzione qualsiasi: un altro nome
// evita che il lint la scambi per un hook chiamato nel posto sbagliato.
const leggiStato: typeof usePiano = usePiano
const stato = () => (ultimo = leggiStato())

/** Worker finto: "decodifica" restituendo il piano del mese scritto nei byte (es. "2026-07"). */
class WorkerFinto {
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: ((e: { message: string }) => void) | null = null
  postMessage(byte: ArrayBuffer) {
    const [anno, mese] = new TextDecoder().decode(byte).split('-').map(Number)
    const piano = new PianoMensile(anno, mese, [])
    setTimeout(() => this.onmessage?.({ data: { ok: true, piano: piano.toMap(), meseIncerto: false } }), 0)
  }
  terminate() {}
}

/** fetch finto: per ogni id del foglio, il mese che contiene e quanto ci mette. */
function fogli(risposte: Record<string, { mese: string; ritardo?: number }>) {
  vi.stubGlobal('fetch', async (url: string) => {
    const id = /\/d\/([^/]+)\//.exec(url)?.[1] ?? ''
    const r = risposte[id]
    await new Promise((ok) => setTimeout(ok, r.ritardo ?? 0))
    return new Response(new TextEncoder().encode(r.mese))
  })
}

const ID_A = 'a'.repeat(30)
const ID_B = 'b'.repeat(30)

beforeEach(() => vi.stubGlobal('Worker', WorkerFinto))
afterEach(() => vi.unstubAllGlobals())

describe('link e mesi', () => {
  it('id del foglio da link o da solo id; etichette dei mesi', () => {
    expect(estraiSheetId(`https://docs.google.com/spreadsheets/d/${ID_A}/edit#gid=0`)).toBe(ID_A)
    expect(estraiSheetId(ID_A)).toBe(ID_A)
    expect(estraiSheetId('ciao')).toBeNull()
    expect(etichettaMese('2026-07')).toBe('Luglio 2026')
    expect(etichettaMese('boh')).toBe('boh')
    expect(chiaveMeseOffset(new PianoMensile(2026, 12, []), 1)).toBe('2027-01')
    expect(chiaveMeseOffset(new PianoMensile(2026, 1, []), -1)).toBe('2025-12')
  })
})

describe('carica', () => {
  it('link non valido: errore senza scaricare', async () => {
    storageFinto()
    setUrl('non è un link')
    await carica()
    expect(stato().errore).toContain('Link non valido')
  })

  it('salva il foglio sotto il suo mese e pota le cache più vecchie di un anno', async () => {
    const dati = storageFinto({
      'flutter.piano_turni_cache_2025-06': '"{}"',
      'flutter.piano_turni_cache_2025-08': '"{}"',
      'flutter.piano_turni_cache_2026-05': '"{}"',
    })
    fogli({ [ID_A]: { mese: '2026-07' } })
    setUrl(`https://docs.google.com/spreadsheets/d/${ID_A}/edit`)
    await carica()
    expect(stato().errore).toBeNull()
    expect(ultimo?.fogli['2026-07']).toContain(ID_A)
    expect(dati.has('flutter.piano_turni_cache_2026-07')).toBe(true)
    // Limite: luglio 2025. Giugno via, agosto e maggio 2026 restano.
    expect(dati.has('flutter.piano_turni_cache_2025-06')).toBe(false)
    expect(dati.has('flutter.piano_turni_cache_2025-08')).toBe(true)
    expect(dati.get('flutter.piano_turni_ultimo_mese')).toBe('"2026-07"')
  })

  it('un download superato non scrive niente e non porta il suo errore', async () => {
    const dati = storageFinto()
    fogli({ [ID_A]: { mese: '2026-08', ritardo: 30 }, [ID_B]: { mese: '2026-09' } })
    setUrl(`https://docs.google.com/spreadsheets/d/${ID_A}/edit`)
    const lento = carica()
    // L'utente cambia foglio mentre il primo scarica.
    setUrl(`https://docs.google.com/spreadsheets/d/${ID_B}/edit`)
    await carica()
    await lento
    expect(stato().piano?.mese).toBe(9)
    expect(dati.get('flutter.piano_turni_url')).toContain(ID_B)
    expect(dati.has('flutter.piano_turni_cache_2026-08')).toBe(false)
    expect(ultimo?.caricando).toBe(false)
  })

  it('eliminare un foglio toglie link e cache e lo ricorda come rimosso', () => {
    const dati = storageFinto({ 'flutter.piano_turni_cache_2026-09': '"{}"' })
    eliminaFoglio('2026-09')
    expect(stato().fogli['2026-09']).toBeUndefined()
    expect(dati.has('flutter.piano_turni_cache_2026-09')).toBe(false)
    expect(dati.get('flutter.piano_turni_fogli_rimossi')).toContain('2026-09')
  })
})

describe('sincronizzaFogli', () => {
  it('senza account non chiede niente al server, nemmeno a mano', async () => {
    storageFinto()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await sincronizzaFogli(true)).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("con l'account manda il token e aggiunge solo i mesi che mancano", async () => {
    storageFinto({ 'flutter.account_token': '"abc"' })
    const richieste: RequestInit[] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      richieste.push(init)
      return new Response(JSON.stringify([{ chiave: '2027-03', url: `https://docs.google.com/spreadsheets/d/${ID_A}/edit` }]))
    })
    expect(await sincronizzaFogli()).toBe(1)
    expect(new Headers(richieste[0].headers).get('Authorization')).toBe('Bearer abc')
    expect(stato().fogli['2027-03']).toContain(ID_A)
    expect(await sincronizzaFogli()).toBe(0)
  })
})

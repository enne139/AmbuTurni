import { afterEach, describe, expect, it, vi } from 'vitest'
import { Backend, datiMaterialeCondiviso, ErroreBackend, indirizzoSicuro, messaggioErroreBackend, NonAutorizzato, NonTrovato, normalizzaUrl } from './backend'

afterEach(() => vi.unstubAllGlobals())

/** fetch finto: risponde sempre [stato] col corpo dato, e ricorda le richieste. */
function server(stato: number, corpo: unknown) {
  const richieste: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    richieste.push({ url, init })
    return new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status: stato })
  })
  return richieste
}

describe('indirizzo del server', () => {
  it('normalizza: https se manca lo schema, niente barre finali', () => {
    expect(normalizzaUrl(' esempio.it/ ')).toBe('https://esempio.it')
    expect(normalizzaUrl('http://localhost:3000//')).toBe('http://localhost:3000')
    expect(normalizzaUrl('')).toBe('')
  })
  it('solo https, http solo per il computer stesso', () => {
    expect(indirizzoSicuro('https://esempio.it')).toBe(true)
    expect(indirizzoSicuro('http://localhost:3000')).toBe(true)
    expect(indirizzoSicuro('http://127.0.0.1')).toBe(true)
    expect(indirizzoSicuro('http://esempio.it')).toBe(false)
    expect(indirizzoSicuro('javascript:alert(1)')).toBe(false)
    expect(indirizzoSicuro('non un indirizzo')).toBe(false)
  })
})

describe('chiamate', () => {
  it('login: token e cambio obbligatorio, col token nelle chiamate dopo', async () => {
    const richieste = server(200, { token: 'abc', deveCambiarePassword: true })
    expect(await new Backend('https://esempio.it/').loginUtente('mario', 'x')).toEqual({ token: 'abc', deveCambiarePassword: true })
    expect(richieste[0].url).toBe('https://esempio.it/api/utenti/login')
    const dopo = server(200, [])
    await new Backend('https://esempio.it').getComunicati('abc')
    expect(new Headers(dopo[0].init?.headers).get('Authorization')).toBe('Bearer abc')
  })
  it('cambio password: il token nuovo, o null da un server vecchio', async () => {
    server(200, { ok: true, token: 'nuovo' })
    expect(await new Backend('https://esempio.it').cambiaPassword('vecchio', 'a', 'b')).toBe('nuovo')
    server(200, { ok: true })
    expect(await new Backend('https://esempio.it').cambiaPassword('vecchio', 'a', 'b')).toBeNull()
  })
  it('401, 404 e altri errori con il messaggio del server', async () => {
    server(401, { error: 'Sessione scaduta' })
    await expect(new Backend('https://esempio.it').getComunicati('x')).rejects.toBeInstanceOf(NonAutorizzato)
    server(404, 'pagina del proxy')
    await expect(new Backend('https://esempio.it').getComunicati('x')).rejects.toBeInstanceOf(NonTrovato)
    server(400, { error: 'password attuale errata' })
    const e = await new Backend('https://esempio.it').cambiaPassword('x', 'a', 'b').catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ErroreBackend)
    expect(e).not.toBeInstanceOf(NonAutorizzato)
    expect(messaggioErroreBackend(e)).toBe('Errore del server (400): password attuale errata.')
  })
  it('risposta non JSON o di forma sbagliata', async () => {
    server(200, '<html>proxy</html>')
    await expect(new Backend('https://esempio.it').getOspedali()).rejects.toThrow('formato inatteso')
    server(200, { non: 'una lista' })
    await expect(new Backend('https://esempio.it').getOspedali()).rejects.toThrow('non riconosciuta')
  })
  it('mezzi: solo nomi di due cifre, senza doppioni, in ordine', async () => {
    server(200, [{ nome: '12' }, '03', { nome: ' 12 ' }, { nome: 'ABC' }, 5, { nome: '7' }])
    expect(await new Backend('https://esempio.it').getMezzi()).toEqual(['03', '12'])
  })
})

describe('messaggi', () => {
  it('timeout, rete e corpo del materiale condiviso', () => {
    expect(messaggioErroreBackend(new DOMException('x', 'TimeoutError'))).toBe('Il server non risponde (timeout).')
    expect(messaggioErroreBackend(new TypeError('Failed to fetch'))).toContain('Impossibile contattare il server')
    expect(datiMaterialeCondiviso({ materiale: ' Garze ', quantita: 2, unita: ' ', posizione: null, mezzo: ' 12 ', note: '' })).toEqual({
      materiale: 'Garze',
      quantita: 2,
      unita: null,
      posizione: null,
      mezzo: '12',
      note: null,
    })
  })
})

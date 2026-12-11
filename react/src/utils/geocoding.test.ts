import { afterEach, describe, expect, it, vi } from 'vitest'
import { geocodifica } from './geocoding'

afterEach(() => vi.unstubAllGlobals())

describe('geocodifica', () => {
  it('coordinate e regione dal primo risultato', async () => {
    const chiamate: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      chiamate.push(url)
      return new Response(JSON.stringify([{ lat: '45.04', lon: '7.67', address: { state: 'Piemonte' } }]))
    })
    expect(await geocodifica('Corso Bramante 88, Torino')).toEqual({ lat: 45.04, lng: 7.67, regione: 'Piemonte' })
    expect(new URL(chiamate[0]).searchParams.get('q')).toBe('Corso Bramante 88, Torino')
  })
  it('null, mai un errore: vuoto, niente risultati, errore HTTP, rete giù', async () => {
    const fetch = vi.fn(async () => new Response('[]'))
    vi.stubGlobal('fetch', fetch)
    expect(await geocodifica('  ')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    expect(await geocodifica('via inesistente')).toBeNull()
    vi.stubGlobal('fetch', async () => new Response('limite', { status: 429 }))
    expect(await geocodifica('x')).toBeNull()
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([{ lat: 'boh', lon: '7' }])))
    expect(await geocodifica('x')).toBeNull()
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    expect(await geocodifica('x')).toBeNull()
  })
})

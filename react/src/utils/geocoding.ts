// Geocoding dell'indirizzo di un ospedale con Nominatim (OpenStreetMap),
// come lib/utils/geocoding_api.dart: l'unico servizio gratuito senza chiave.
// Un browser non può impostare lo User-Agent: Nominatim riconosce le app
// web dal Referer, che il browser manda da solo.

export interface Coordinate {
  lat: number
  lng: number
  regione: string | null
}

/**
 * Coordinate (e regione, da address.state) di un indirizzo; null, mai
 * un'eccezione, se vuoto, non trovato, errore o offline: è un
 * arricchimento, non deve mai bloccare il salvataggio di un ospedale.
 */
export async function geocodifica(indirizzo: string): Promise<Coordinate | null> {
  if (!indirizzo.trim()) return null
  try {
    const q = new URLSearchParams({ q: indirizzo, format: 'json', limit: '1', addressdetails: '1' })
    const resp = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, {
      headers: { 'Accept-Language': 'it' },
      signal: AbortSignal.timeout(15_000),
    })
    if (resp.status !== 200) return null
    const v: unknown = await resp.json()
    if (!Array.isArray(v) || v.length === 0) return null
    const primo = v[0] as { lat?: unknown; lon?: unknown; address?: { state?: unknown } }
    const lat = Number(primo.lat)
    const lng = Number(primo.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    const regione = typeof primo.address?.state === 'string' && primo.address.state ? primo.address.state : null
    return { lat, lng, regione }
  } catch {
    return null
  }
}

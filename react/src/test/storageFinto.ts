import { vi } from 'vitest'

/**
 * localStorage finto per i test in Node, con le chiavi come le salva il
 * browser (prefisso "flutter." compreso). Restituisce la mappa, per
 * controllare cosa è stato scritto.
 */
export function storageFinto(iniziale: Record<string, string> = {}): Map<string, string> {
  const dati = new Map(Object.entries(iniziale))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => dati.get(k) ?? null,
    setItem: (k: string, v: string) => void dati.set(k, v),
    removeItem: (k: string) => void dati.delete(k),
    key: (i: number) => [...dati.keys()][i] ?? null,
    get length() {
      return dati.size
    },
  })
  return dati
}

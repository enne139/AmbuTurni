import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

// Contatore delle modifiche ai dati: chi scrive nel database lo fa salire, e
// le schermate che leggono si ricaricano. Più semplice di una cache per ogni
// tabella, e basta finché le liste sono di qualche migliaio di righe.

interface ValoreDati {
  versione: number
  datiCambiati: () => void
}

const Contesto = createContext<ValoreDati>({ versione: 0, datiCambiati: () => {} })

export function DatiProvider({ children }: { children: ReactNode }) {
  const [versione, setVersione] = useState(0)
  const datiCambiati = useCallback(() => setVersione((v) => v + 1), [])
  const valore = useMemo(() => ({ versione, datiCambiati }), [versione, datiCambiati])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export const useDati = () => useContext(Contesto)

type Caricamento<T> = { stato: 'caricamento' } | { stato: 'pronto'; dati: T } | { stato: 'errore'; errore: string }

/**
 * Esegue [carica] all'apertura, a ogni modifica dei dati e quando cambia
 * qualcosa in [dipendenze] (filtri, ricerca). Una risposta arrivata dopo una
 * più nuova viene ignorata, per non mostrare dati vecchi. Mentre ricarica
 * tiene i dati di prima, così la lista non lampeggia.
 */
export function useCaricamento<T>(carica: () => Promise<T>, dipendenze: unknown[] = []): Caricamento<T> {
  const { versione } = useDati()
  const [stato, setStato] = useState<Caricamento<T>>({ stato: 'caricamento' })
  useEffect(() => {
    let valido = true
    carica().then(
      (dati) => valido && setStato({ stato: 'pronto', dati }),
      (e: unknown) => valido && setStato({ stato: 'errore', errore: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      valido = false
    }
    // [carica] cambia a ogni render: si ricarica solo quando cambiano i dati
    // o le dipendenze dichiarate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versione, ...dipendenze])
  return stato
}

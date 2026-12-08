import { useState, type Dispatch, type SetStateAction } from 'react'

// In Flutter le schede restano montate (IndexedStack) e filtri, ricerca e
// giorno scelto sopravvivono al cambio di scheda. Qui le schermate si
// smontano a ogni cambio di pagina: questi valori stanno in memoria fuori
// da React, finché l'app resta aperta.
const memoria = new Map<string, unknown>()

/** Come useState, ma il valore resta fra un'apertura e l'altra della schermata. */
export function useRicordato<T>(chiave: string, iniziale: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [valore, setValore] = useState<T>(() => {
    if (memoria.has(chiave)) return memoria.get(chiave) as T
    return typeof iniziale === 'function' ? (iniziale as () => T)() : iniziale
  })
  const imposta: Dispatch<SetStateAction<T>> = (v) => {
    setValore((prima) => {
      const nuovo = typeof v === 'function' ? (v as (p: T) => T)(prima) : v
      memoria.set(chiave, nuovo)
      return nuovo
    })
  }
  return [valore, imposta]
}

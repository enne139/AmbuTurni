import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

// In Flutter le schede restano montate (IndexedStack) e filtri, ricerca e
// giorno scelto sopravvivono al cambio di scheda. Qui le schermate si
// smontano a ogni cambio di pagina: questi valori stanno in memoria fuori
// da React, finché l'app resta aperta.
const memoria = new Map<string, unknown>()

/**
 * Come useState, ma il valore resta fra un'apertura e l'altra della schermata.
 * Un id ricordato può non esistere più (associazione eliminata): chi lo usa
 * come filtro lo controlla, vedi filtroEsistente.
 */
export function useRicordato<T>(chiave: string, iniziale: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [valore, setValore] = useState<T>(() => {
    if (memoria.has(chiave)) return memoria.get(chiave) as T
    return typeof iniziale === 'function' ? (iniziale as () => T)() : iniziale
  })
  // In un effetto e non dentro setValore: la funzione passata a setState
  // deve restare pura (in sviluppo React la chiama due volte).
  useEffect(() => {
    memoria.set(chiave, valore)
  }, [chiave, valore])
  return [valore, setValore]
}

/**
 * Il filtro per associazione ricordato, solo se l'associazione c'è ancora.
 * Eliminata, la lista restava vuota senza nessun filtro visibile nel menu.
 * Finché le anagrafiche non sono caricate il filtro resta com'è.
 */
export function filtroEsistente(filtro: string | null, anag: { caricato: boolean; associazione: (id: string) => unknown }): string | null {
  return filtro !== null && anag.caricato && !anag.associazione(filtro) ? null : filtro
}

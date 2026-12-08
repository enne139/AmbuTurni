import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { db } from '../db/client'
import { campoSpeciale, tipoSupportato, type CampoServizio } from './campi'
import { useDati } from './DatiContext'
import {
  contaOccorrenzeAssociazioni,
  contaOccorrenzeOspedali,
  contaOccorrenzePersone,
  contaOccorrenzeTipologie,
  getAssociazioni,
  getCampiServizio,
  getOspedali,
  getPersone,
  getTipologieTurno,
} from './helpers'
import type { Associazione, Ospedale, Persona, TipologiaTurno } from './modelli'

// Anagrafiche e campi dei servizi, come AnagraficheProvider in Flutter:
// servono a quasi tutte le schermate per mostrare nomi al posto degli id.
// Si ricaricano a ogni modifica dei dati (contatore di DatiContext), così
// anche i conteggi d'uso restano allineati dopo un turno salvato.

export interface Anagrafiche {
  caricato: boolean
  associazioni: Associazione[]
  persone: Persona[]
  ospedali: Ospedale[]
  tipologie: TipologiaTurno[]
  campiServizio: CampoServizio[]
  /** Solo i campi da mostrare: visibili e di un tipo che questa versione sa disegnare. */
  campiVisibili: CampoServizio[]
  conteggioAssociazioni: Map<string, number>
  conteggioPersone: Map<string, number>
  conteggioOspedali: Map<string, number>
  conteggioTipologie: Map<string, number>
  associazione: (id: string | null | undefined) => Associazione | undefined
  persona: (id: string | null | undefined) => Persona | undefined
  ospedale: (id: string | null | undefined) => Ospedale | undefined
  tipologia: (id: string | null | undefined) => TipologiaTurno | undefined
}

interface Liste {
  associazioni: Associazione[]
  persone: Persona[]
  ospedali: Ospedale[]
  tipologie: TipologiaTurno[]
  campiServizio: CampoServizio[]
  conteggioAssociazioni: Map<string, number>
  conteggioPersone: Map<string, number>
  conteggioOspedali: Map<string, number>
  conteggioTipologie: Map<string, number>
}

const VUOTE: Liste = {
  associazioni: [],
  persone: [],
  ospedali: [],
  tipologie: [],
  campiServizio: [],
  conteggioAssociazioni: new Map(),
  conteggioPersone: new Map(),
  conteggioOspedali: new Map(),
  conteggioTipologie: new Map(),
}

/**
 * Ogni lettura è indipendente: se una fallisce le altre arrivano comunque
 * (stessa scelta della versione Flutter), e l'errore finisce in console.
 */
async function prova<T>(nome: string, f: () => Promise<T>, vuoto: T): Promise<T> {
  try {
    return await f()
  } catch (e) {
    console.error(`[anagrafiche] ${nome} non caricati`, e)
    return vuoto
  }
}

async function caricaListe(): Promise<Liste> {
  const [associazioni, persone, ospedali, tipologie, campiServizio] = await Promise.all([
    prova('associazioni', () => getAssociazioni(db), []),
    prova('persone', () => getPersone(db), []),
    prova('ospedali', () => getOspedali(db), []),
    prova('tipologie', () => getTipologieTurno(db), []),
    prova('campi dei servizi', () => getCampiServizio(db), []),
  ])
  const [conteggioAssociazioni, conteggioPersone, conteggioOspedali, conteggioTipologie] = await Promise.all([
    prova('conteggi associazioni', () => contaOccorrenzeAssociazioni(db), new Map<string, number>()),
    prova('conteggi persone', () => contaOccorrenzePersone(db), new Map<string, number>()),
    prova('conteggi ospedali', () => contaOccorrenzeOspedali(db), new Map<string, number>()),
    prova('conteggi tipologie', () => contaOccorrenzeTipologie(db), new Map<string, number>()),
  ])
  return {
    associazioni,
    persone,
    ospedali,
    tipologie,
    campiServizio,
    conteggioAssociazioni,
    conteggioPersone,
    conteggioOspedali,
    conteggioTipologie,
  }
}

const Contesto = createContext<Anagrafiche | null>(null)

export function AnagraficheProvider({ children }: { children: ReactNode }) {
  const { versione } = useDati()
  const [liste, setListe] = useState<Liste | null>(null)
  useEffect(() => {
    let valido = true
    void caricaListe().then((l) => valido && setListe(l))
    return () => {
      valido = false
    }
  }, [versione])

  const valore = useMemo<Anagrafiche>(() => {
    const l = liste ?? VUOTE
    const indice = <T extends { id: string }>(v: T[]) => {
      const m = new Map(v.map((e) => [e.id, e]))
      return (id: string | null | undefined) => (id ? m.get(id) : undefined)
    }
    return {
      ...l,
      caricato: liste !== null,
      campiVisibili: l.campiServizio.filter((c) => c.visibile && (tipoSupportato(c) || campoSpeciale(c))),
      associazione: indice(l.associazioni),
      persona: indice(l.persone),
      ospedale: indice(l.ospedali),
      tipologia: indice(l.tipologie),
    }
  }, [liste])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export function useAnagrafiche(): Anagrafiche {
  const v = useContext(Contesto)
  if (!v) throw new Error('useAnagrafiche fuori da AnagraficheProvider')
  return v
}

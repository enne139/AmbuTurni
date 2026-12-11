import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
  /** Letture non riuscite all'ultimo caricamento (nomi da mostrare): vuoto se è andato tutto bene. */
  errori: string[]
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
  /** Nome della tipologia, o l'id se non c'è più. */
  nomeTipologia: (id: string) => string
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
 * (stessa scelta della versione Flutter). Quella fallita tiene i dati di
 * prima, e il suo nome finisce in [errori]: prima diventava una lista
 * vuota, e l'app mostrava "nessuna persona" come se il database fosse vuoto.
 */
async function caricaListe(precedenti: Liste): Promise<{ liste: Liste; errori: string[] }> {
  const errori: string[] = []
  const prova = async <K extends keyof Liste>(chiave: K, nome: string, f: () => Promise<Liste[K]>): Promise<Liste[K]> => {
    try {
      return await f()
    } catch (e) {
      console.error(`[anagrafiche] ${nome} non caricati`, e)
      errori.push(nome)
      return precedenti[chiave]
    }
  }
  const [associazioni, persone, ospedali, tipologie, campiServizio] = await Promise.all([
    prova('associazioni', 'associazioni', () => getAssociazioni(db)),
    prova('persone', 'persone', () => getPersone(db)),
    prova('ospedali', 'ospedali', () => getOspedali(db)),
    prova('tipologie', 'tipologie', () => getTipologieTurno(db)),
    prova('campiServizio', 'campi dei servizi', () => getCampiServizio(db)),
  ])
  const [conteggioAssociazioni, conteggioPersone, conteggioOspedali, conteggioTipologie] = await Promise.all([
    prova('conteggioAssociazioni', 'conteggi delle associazioni', () => contaOccorrenzeAssociazioni(db)),
    prova('conteggioPersone', 'conteggi delle persone', () => contaOccorrenzePersone(db)),
    prova('conteggioOspedali', 'conteggi degli ospedali', () => contaOccorrenzeOspedali(db)),
    prova('conteggioTipologie', 'conteggi delle tipologie', () => contaOccorrenzeTipologie(db)),
  ])
  return {
    liste: {
      associazioni,
      persone,
      ospedali,
      tipologie,
      campiServizio,
      conteggioAssociazioni,
      conteggioPersone,
      conteggioOspedali,
      conteggioTipologie,
    },
    errori,
  }
}

const Contesto = createContext<Anagrafiche | null>(null)

export function AnagraficheProvider({ children }: { children: ReactNode }) {
  const { versione } = useDati()
  const [stato, setStato] = useState<{ liste: Liste; errori: string[] } | null>(null)
  const precedenti = useRef<Liste>(VUOTE)
  useEffect(() => {
    let valido = true
    void caricaListe(precedenti.current).then((esito) => {
      if (!valido) return
      precedenti.current = esito.liste
      setStato(esito)
    })
    return () => {
      valido = false
    }
  }, [versione])

  const liste = stato?.liste ?? null
  const errori = stato?.errori
  const valore = useMemo<Anagrafiche>(() => {
    const l = liste ?? VUOTE
    const indice = <T extends { id: string }>(v: T[]) => {
      const m = new Map(v.map((e) => [e.id, e]))
      return (id: string | null | undefined) => (id ? m.get(id) : undefined)
    }
    return {
      ...l,
      caricato: liste !== null,
      errori: errori ?? [],
      campiVisibili: l.campiServizio.filter((c) => c.visibile && (tipoSupportato(c) || campoSpeciale(c))),
      associazione: indice(l.associazioni),
      persona: indice(l.persone),
      ospedale: indice(l.ospedali),
      tipologia: indice(l.tipologie),
      nomeTipologia: (id: string) => l.tipologie.find((t) => t.id === id)?.nome ?? id,
    }
  }, [liste, errori])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export function useAnagrafiche(): Anagrafiche {
  const v = useContext(Contesto)
  if (!v) throw new Error('useAnagrafiche fuori da AnagraficheProvider')
  return v
}

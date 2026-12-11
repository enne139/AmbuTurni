import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Backend, ErroreBackend, NonAutorizzato } from '../utils/backend'
import { leggiBool, leggiStringa, PREF, scriviPref } from '../utils/prefs'
import { caricaToolsAttivi } from './tools'

// Stato condiviso dell'app che vive nelle preferenze: navigazione, tool
// attivi, account e tutorial. Corrisponde a NavigazioneProvider,
// ToolsProvider, AccountProvider e TutorialProvider della versione Flutter.

/** Pagina mostrata all'avvio. "piano_turni" vale solo con Piano turni in navbar. */
export type PaginaPrincipale = 'attivita' | 'tools' | 'piano_turni'

interface Navigazione {
  attivitaStatisticheAttive: boolean
  pianoTurniInNavbar: boolean
  paginaPrincipale: PaginaPrincipale
}

interface Account {
  username: string | null
  token: string | null
  deveCambiarePassword: boolean
}

/**
 * Default senza preferenze (richiesta dell'utente, come in Flutter):
 * Attività e Statistiche spente, Piano turni in navbar e come pagina principale.
 */
function leggiNavigazione(): Navigazione {
  const attivitaStatisticheAttive = leggiBool(PREF.attivitaStatisticheAttive) ?? false
  const pianoTurniInNavbar = leggiBool(PREF.pianoTurniInNavbar) ?? true
  const salvata = leggiStringa(PREF.paginaPrincipale)
  let paginaPrincipale: PaginaPrincipale = salvata === 'tools' || salvata === 'attivita' ? salvata : 'piano_turni'
  // Una pagina salvata che non è più in navbar ripiega su Tools.
  const valida =
    paginaPrincipale === 'tools' ||
    (paginaPrincipale === 'attivita' && attivitaStatisticheAttive) ||
    (paginaPrincipale === 'piano_turni' && pianoTurniInNavbar)
  if (!valida) paginaPrincipale = 'tools'
  return { attivitaStatisticheAttive, pianoTurniInNavbar, paginaPrincipale }
}

function leggiAccount(): Account {
  return {
    token: leggiStringa(PREF.accountToken),
    username: leggiStringa(PREF.accountUsername),
    deveCambiarePassword: leggiBool(PREF.accountDeveCambiarePassword) ?? false,
  }
}

interface ValoreStato {
  navigazione: Navigazione
  setAttivitaStatisticheAttive: (v: boolean) => void
  setPianoTurniInNavbar: (v: boolean) => void
  setPaginaPrincipale: (p: PaginaPrincipale) => void

  toolAttivo: (id: string) => boolean
  setToolAttivo: (id: string, v: boolean) => void

  account: Account
  login: (username: string, password: string) => Promise<void>
  cambiaPassword: (attuale: string, nuova: string) => Promise<void>
  logout: () => void

  /** Contatore: ogni incremento fa partire il tutorial. */
  richiestaTutorial: number
  richiediTutorial: () => void
  segnaTutorialCompletato: () => void
  /** Cognome scritto nel primo passo del tutorial, per il Piano turni già aperto. */
  nomeDalTutorial: string | null
  impostaNomeCercato: (nome: string) => void

  /** Rilegge tutto dalle preferenze, per esempio dopo un import. */
  ricarica: () => void
}

const Contesto = createContext<ValoreStato | null>(null)

export function StatoAppProvider({ children }: { children: ReactNode }) {
  const [navigazione, setNavigazione] = useState(leggiNavigazione)
  const [toolsAttivi, setToolsAttivi] = useState(caricaToolsAttivi)
  const [account, setAccount] = useState(leggiAccount)
  // Al primo avvio il tutorial parte da solo; poi solo da Impostazioni.
  const [richiestaTutorial, setRichiestaTutorial] = useState(() => (leggiBool(PREF.tutorialCompletato) ? 0 : 1))
  const [nomeDalTutorial, setNomeDalTutorial] = useState<string | null>(null)

  // Fuori dal useMemo: le schermate lo usano negli effetti, e una funzione
  // nuova a ogni cambio dell'account li faceva ripartire.
  const logout = useCallback(() => {
    setAccount({ username: null, token: null, deveCambiarePassword: false })
    scriviPref(PREF.accountToken, null)
    scriviPref(PREF.accountUsername, null)
    scriviPref(PREF.accountDeveCambiarePassword, null)
  }, [])

  const scriviNavigazione = useCallback((n: Navigazione) => {
    setNavigazione(n)
    scriviPref(PREF.attivitaStatisticheAttive, n.attivitaStatisticheAttive)
    scriviPref(PREF.pianoTurniInNavbar, n.pianoTurniInNavbar)
    scriviPref(PREF.paginaPrincipale, n.paginaPrincipale)
  }, [])

  const valore = useMemo<ValoreStato>(
    () => ({
      navigazione,
      // Spegnere Attività mentre è la pagina principale sposta la scelta su
      // Tools: altrimenti l'app si aprirebbe su una scheda che non c'è più.
      setAttivitaStatisticheAttive: (v) =>
        scriviNavigazione({
          ...navigazione,
          attivitaStatisticheAttive: v,
          paginaPrincipale: !v && navigazione.paginaPrincipale === 'attivita' ? 'tools' : navigazione.paginaPrincipale,
        }),
      // Accenderlo porta Piano turni a pagina principale (è il motivo per
      // cui lo si accende); spegnerlo ripiega su Attività o Tools.
      setPianoTurniInNavbar: (v) =>
        scriviNavigazione({
          ...navigazione,
          pianoTurniInNavbar: v,
          paginaPrincipale: v
            ? 'piano_turni'
            : navigazione.paginaPrincipale === 'piano_turni'
              ? navigazione.attivitaStatisticheAttive
                ? 'attivita'
                : 'tools'
              : navigazione.paginaPrincipale,
        }),
      setPaginaPrincipale: (p) => scriviNavigazione({ ...navigazione, paginaPrincipale: p }),

      toolAttivo: (id) => toolsAttivi.has(id),
      setToolAttivo: (id, v) => {
        const nuovi = new Set(toolsAttivi)
        if (v) nuovi.add(id)
        else nuovi.delete(id)
        setToolsAttivi(nuovi)
        scriviPref(PREF.toolsAttivi, [...nuovi])
      },

      account,
      login: async (username, password) => {
        const esito = await new Backend().loginUtente(username, password)
        setAccount({ username, token: esito.token, deveCambiarePassword: esito.deveCambiarePassword })
        scriviPref(PREF.accountToken, esito.token)
        scriviPref(PREF.accountUsername, username)
        scriviPref(PREF.accountDeveCambiarePassword, esito.deveCambiarePassword)
      },
      cambiaPassword: async (attuale, nuova) => {
        if (!account.token) throw new NonAutorizzato('Sessione scaduta: accedi di nuovo.')
        let token: string | null
        try {
          token = await new Backend().cambiaPassword(account.token, attuale, nuova)
        } catch (e) {
          // 401: sessione non più valida (password cambiata altrove, account
          // eliminato). La password attuale sbagliata è un 400, non esce.
          if (e instanceof NonAutorizzato) logout()
          throw e
        }
        if (!token) {
          // Password cambiata, ma senza un token nuovo quello vecchio non vale più.
          logout()
          throw new ErroreBackend('Password cambiata: accedi di nuovo con quella nuova.')
        }
        setAccount({ ...account, token, deveCambiarePassword: false })
        scriviPref(PREF.accountToken, token)
        scriviPref(PREF.accountDeveCambiarePassword, false)
      },
      logout,

      richiestaTutorial,
      richiediTutorial: () => setRichiestaTutorial((n) => n + 1),
      segnaTutorialCompletato: () => scriviPref(PREF.tutorialCompletato, true),
      nomeDalTutorial,
      // Stessa preferenza della ricerca volontario del Piano turni: i
      // segnalini "sei di turno" compaiono subito. Vuoto = non impostare.
      impostaNomeCercato: (nome) => {
        const v = nome.trim()
        if (!v) return
        setNomeDalTutorial(v)
        scriviPref(PREF.pianoTurniUltimaRicerca, v)
      },

      ricarica: () => {
        setNavigazione(leggiNavigazione())
        setToolsAttivi(caricaToolsAttivi())
        setAccount(leggiAccount())
      },
    }),
    [navigazione, toolsAttivi, account, richiestaTutorial, nomeDalTutorial, scriviNavigazione, logout],
  )
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export function useStatoApp(): ValoreStato {
  const v = useContext(Contesto)
  if (!v) throw new Error('useStatoApp fuori da StatoAppProvider')
  return v
}

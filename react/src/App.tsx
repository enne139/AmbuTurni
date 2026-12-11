import BarChart from '@mui/icons-material/BarChart'
import BarChartOutlined from '@mui/icons-material/BarChartOutlined'
import CalendarToday from '@mui/icons-material/CalendarToday'
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined'
import EventBusy from '@mui/icons-material/EventBusy'
import EventBusyOutlined from '@mui/icons-material/EventBusyOutlined'
import Handyman from '@mui/icons-material/Handyman'
import HandymanOutlined from '@mui/icons-material/HandymanOutlined'
import Settings from '@mui/icons-material/Settings'
import SettingsOutlined from '@mui/icons-material/SettingsOutlined'
import { Alert, BottomNavigation, BottomNavigationAction, CssBaseline, Paper, useMediaQuery } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import AvvisoAggiornamento from './componenti/AvvisoAggiornamento'
import { DialoghiProvider, useDialoghi } from './componenti/Dialoghi'
import { Caricamento, ConBarraSchede } from './componenti/Pagina'
import { Tutorial, type PassoTutorial } from './componenti/Tutorial'
import { AnagraficheProvider } from './dati/Anagrafiche'
import { DatiProvider } from './dati/DatiContext'
import { statoDb as apriDb } from './db/client'
import type { StatoDb } from './db/worker'
import { ErroreSchermata } from './componenti/ErroreSchermata'
import Attivita from './schermate/attivita/ListaAttivita'
import Tools from './schermate/tools/Tools'
import { StatoAppProvider, useStatoApp, type PaginaPrincipale } from './stato/StatoApp'
import { creaTema, leggiModalitaTema, type ModalitaTema } from './tema'
import { PREF, scriviPref } from './utils/prefs'

// Le schermate si caricano quando si aprono (React.lazy): all'avvio il
// browser legge solo il codice della lista attività e dei tools, le due
// pagine principali leggere. I file sono comunque tutti nel precache del
// service worker, quindi aprire una schermata non chiede la rete.
const Dettaglio = lazy(() => import('./schermate/attivita/Dettaglio'))
const EditorNote = lazy(() => import('./schermate/attivita/EditorNote'))
const FormAttivita = lazy(() => import('./schermate/attivita/FormAttivita'))
const FormServizio = lazy(() => import('./schermate/attivita/FormServizio'))
const Anagrafiche = lazy(() => import('./schermate/anagrafiche/Anagrafiche'))
const TurniOspedale = lazy(() => import('./schermate/anagrafiche/ListeFiltrate').then((m) => ({ default: m.TurniOspedale })))
const TurniPersona = lazy(() => import('./schermate/anagrafiche/ListeFiltrate').then((m) => ({ default: m.TurniPersona })))
const CambiaPassword = lazy(() => import('./schermate/impostazioni/CambiaPassword'))
const CampiServizio = lazy(() => import('./schermate/impostazioni/CampiServizio'))
const FormCampo = lazy(() => import('./schermate/impostazioni/FormCampo').then((m) => ({ default: m.FormCampo })))
const Impostazioni = lazy(() => import('./schermate/impostazioni/Impostazioni'))
const Privacy = lazy(() => import('./schermate/impostazioni/Privacy'))
const PianoTurni = lazy(() => import('./schermate/piano/PianoTurni'))
const RicercaVolontario = lazy(() => import('./schermate/piano/RicercaVolontario'))
const Statistiche = lazy(() => import('./schermate/Statistiche'))
const Comunicati = lazy(() => import('./schermate/tools/Comunicati'))
const Formazione = lazy(() => import('./schermate/tools/Formazione'))
const ListaOspedali = lazy(() => import('./schermate/tools/ListaOspedali'))
const AccessoMateriali = lazy(() => import('./schermate/tools/materiali/AccessoMateriali'))
const CatalogoMateriali = lazy(() => import('./schermate/tools/materiali/CatalogoMateriali'))
const FormMaterialeUsato = lazy(() => import('./schermate/tools/materiali/FormMaterialeUsato'))
const MaterialiUsati = lazy(() => import('./schermate/tools/materiali/MaterialiUsati'))
const FormTessera = lazy(() => import('./schermate/tools/tessere/FormTessera'))
const MostraTessera = lazy(() => import('./schermate/tools/tessere/MostraTessera'))
const Tessere = lazy(() => import('./schermate/tools/tessere/Tessere'))

type Avvio = { stato: 'apertura' } | { stato: 'pronto'; db: StatoDb } | { stato: 'errore'; errore: string }

export default function App() {
  const [modalita, setModalita] = useState(leggiModalitaTema)
  const sistemaScuro = useMediaQuery('(prefers-color-scheme: dark)')
  const scuro = modalita === 'sistema' ? sistemaScuro : modalita === 'scuro'
  const tema = useMemo(() => creaTema(scuro), [scuro])

  const [avvio, setAvvio] = useState<Avvio>({ stato: 'apertura' })
  useEffect(() => {
    apriDb().then(
      (db) => setAvvio({ stato: 'pronto', db }),
      (e: unknown) => setAvvio({ stato: 'errore', errore: e instanceof Error ? e.message : String(e) }),
    )
    // Chiede al browser di non cancellare i dati quando manca spazio. Per le
    // app installate di solito lo concede senza chiedere niente all'utente.
    void navigator.storage?.persist?.()
  }, [])

  function cambiaModalita(m: ModalitaTema) {
    setModalita(m)
    scriviPref(PREF.modalitaChiara, m === 'sistema' ? null : m === 'chiaro')
  }

  return (
    <ThemeProvider theme={tema}>
      <CssBaseline />
      {avvio.stato === 'apertura' && <Attesa />}
      {avvio.stato === 'errore' && (
        <Alert severity="error" sx={{ m: 2 }}>
          {avvio.errore}
        </Alert>
      )}
      {avvio.stato === 'pronto' && (
        <DatiProvider>
          <StatoAppProvider>
            <AnagraficheProvider>
              <DialoghiProvider>
                <AvvisoImportFlutter stato={avvio.db} />
                {/* basename dal base di Vite: vuoto con l'app alla radice. */}
                <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
                  <Percorsi
                    statoDb={avvio.db}
                    modalitaTema={modalita}
                    cambiaModalitaTema={cambiaModalita}
                    ricaricaTema={() => setModalita(leggiModalitaTema())}
                  />
                </BrowserRouter>
              </DialoghiProvider>
            </AnagraficheProvider>
          </StatoAppProvider>
        </DatiProvider>
      )}
      <AvvisoAggiornamento />
    </ThemeProvider>
  )
}

/** Dopo l'import automatico dei dati della versione Flutter, al primo avvio, lo dice una volta. */
function AvvisoImportFlutter({ stato }: { stato: StatoDb }) {
  const { avvisa } = useDialoghi()
  const detto = useRef(false)
  useEffect(() => {
    if (detto.current) return
    detto.current = true
    if (stato.importatoDaFlutter) avvisa('Ho portato qui i dati della versione precedente di AmbuTurni.')
    else if (stato.erroreImportFlutter) avvisa(`${stato.erroreImportFlutter} Puoi importare un backup da Impostazioni.`)
  }, [stato, avvisa])
  return null
}

const Attesa = () => <Caricamento alCentro />

const PERCORSO_PAGINA: Record<PaginaPrincipale, string> = {
  attivita: '/attivita',
  tools: '/tools',
  piano_turni: '/piano-turni',
}

function Percorsi(p: {
  statoDb: StatoDb
  modalitaTema: ModalitaTema
  cambiaModalitaTema: (m: ModalitaTema) => void
  ricaricaTema: () => void
}) {
  const { navigazione, ricarica } = useStatoApp()
  const { pathname } = useLocation()
  return (
    <Guscio>
      {/* key: cambiando pagina l'errore di quella prima sparisce. */}
      <ErroreSchermata key={pathname}>
        <Suspense fallback={<Attesa />}>
          <Routes>
            <Route path="/" element={<Navigate to={PERCORSO_PAGINA[navigazione.paginaPrincipale]} replace />} />
            <Route path="/attivita" element={<Attivita />} />
            <Route path="/turni/nuovo" element={<FormAttivita tipo="turno" />} />
            <Route path="/turni/:id" element={<Dettaglio tipo="turno" />} />
            <Route path="/turni/:id/modifica" element={<FormAttivita tipo="turno" />} />
            <Route path="/turni/:id/note" element={<EditorNote tipo="turno" />} />
            <Route path="/turni/:id/servizi/nuovo" element={<FormServizio />} />
            <Route path="/turni/:id/servizi/:servizioId" element={<FormServizio />} />
            <Route path="/assistenze/nuova" element={<FormAttivita tipo="assistenza" />} />
            <Route path="/assistenze/:id" element={<Dettaglio tipo="assistenza" />} />
            <Route path="/assistenze/:id/modifica" element={<FormAttivita tipo="assistenza" />} />
            <Route path="/assistenze/:id/note" element={<EditorNote tipo="assistenza" />} />
            <Route path="/anagrafiche" element={<Anagrafiche />} />
            <Route path="/anagrafiche/persone/:id" element={<TurniPersona />} />
            <Route path="/anagrafiche/ospedali/:id" element={<TurniOspedale />} />
            <Route path="/statistiche" element={<Statistiche />} />
            <Route path="/tools" element={<Tools />} />
            <Route path="/piano-turni" element={<PianoTurni />} />
            <Route path="/piano-turni/cerca" element={<RicercaVolontario />} />
            <Route path="/tools/formazione" element={<Formazione />} />
            <Route path="/tools/comunicati" element={<Comunicati />} />
            <Route path="/tools/ospedali" element={<ListaOspedali />} />
            <Route path="/tools/materiali-usati" element={<MaterialiUsati />} />
            <Route path="/tools/materiali-usati/nuovo" element={<FormMaterialeUsato />} />
            <Route path="/tools/materiali-usati/catalogo" element={<CatalogoMateriali />} />
            <Route path="/tools/materiali-usati/accesso" element={<AccessoMateriali />} />
            <Route path="/tools/materiali-usati/condivisi/:id" element={<FormMaterialeUsato condiviso />} />
            <Route path="/tools/materiali-usati/:id" element={<FormMaterialeUsato />} />
            <Route path="/tools/tessere" element={<Tessere />} />
            <Route path="/tools/tessere/nuova" element={<FormTessera />} />
            <Route path="/tools/tessere/:id" element={<MostraTessera />} />
            <Route path="/tools/tessere/:id/modifica" element={<FormTessera />} />
            <Route path="/impostazioni/campi" element={<CampiServizio />} />
            <Route path="/impostazioni/campi/nuovo" element={<FormCampo />} />
            <Route path="/impostazioni/campi/:id" element={<FormCampo />} />
            <Route path="/impostazioni/password" element={<CambiaPassword />} />
            <Route path="/impostazioni/privacy" element={<Privacy />} />
            <Route
              path="/impostazioni"
              element={
                <Impostazioni
                  statoDb={p.statoDb}
                  modalitaTema={p.modalitaTema}
                  cambiaModalitaTema={p.cambiaModalitaTema}
                  // Dopo un import le preferenze possono essere cambiate.
                  ricaricaPreferenze={() => {
                    p.ricaricaTema()
                    ricarica()
                  }}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErroreSchermata>
    </Guscio>
  )
}

interface Scheda {
  percorso: string
  titolo: string
  icona: ReactNode
  iconaScelta: ReactNode
}

/**
 * Schede visibili, nell'ordine della versione Flutter. Attività e
 * Statistiche si spengono insieme (le statistiche riassumono proprio
 * turni e assistenze); Piano turni può stare in navbar.
 */
function useSchede(): Scheda[] {
  const { navigazione } = useStatoApp()
  return [
    ...(navigazione.attivitaStatisticheAttive
      ? [
          { percorso: '/attivita', titolo: 'Attività', icona: <CalendarTodayOutlined />, iconaScelta: <CalendarToday /> },
          { percorso: '/statistiche', titolo: 'Statistiche', icona: <BarChartOutlined />, iconaScelta: <BarChart /> },
        ]
      : []),
    ...(navigazione.pianoTurniInNavbar
      ? [{ percorso: '/piano-turni', titolo: 'Piano turni', icona: <EventBusyOutlined />, iconaScelta: <EventBusy /> }]
      : []),
    { percorso: '/tools', titolo: 'Tools', icona: <HandymanOutlined />, iconaScelta: <Handyman /> },
    { percorso: '/impostazioni', titolo: 'Impostazioni', icona: <SettingsOutlined />, iconaScelta: <Settings /> },
  ]
}

/** Testo del tutorial per ogni scheda; il Piano turni, il tool più complesso, ha più passi. */
const DESCRIZIONE_TUTORIAL: Record<string, string[]> = {
  '/attivita': [
    "Qui gestisci turni e assistenze: crea, cerca e passa alla vista calendario. L'icona in alto apre le Anagrafiche (persone, ospedali, associazioni, tipologie).",
  ],
  '/statistiche': ['Il riepilogo delle tue ore e dei tuoi servizi, filtrabile per associazione.'],
  // Ordine scelto dall'utente: aggiornamento automatico, pallini, icona
  // persona (legata al cognome appena scritto), link del foglio.
  '/piano-turni': [
    'Il calendario mensile della tua associazione: si scarica dal foglio Google condiviso e si aggiorna da solo, senza bisogno di ricaricarlo a mano.',
    'Un pallino per fascia (mattina/pomeriggio/sera/notte) segnala i giorni con equipaggi scoperti: tocca un giorno per il dettaglio di ogni blocco (H24, H12, centralino, assistenze, gettoni), con titolare e sostituti affiancati.',
    "L'icona a forma di persona su un giorno indica che sei di turno quel giorno, in base al nome inserito prima: puoi cambiarlo in qualsiasi momento con la lente di ricerca in alto.",
    'In alto trovi anche il tasto per aprire il link del foglio turni originale nel browser, se preferisci consultarlo direttamente su Google Sheets.',
  ],
  '/tools': [
    'Altri strumenti: materiali usati, lista ospedali con mappa e navigatore.',
    "Trovi anche Archivio comunicati e Repository formazione: contenuti riservati che richiedono le credenziali fornite dall'associazione. Se non le hai ancora, richiedile ai referenti.",
  ],
  '/impostazioni': [
    'Backup dei dati, tool da mostrare in Tools e scelte di navigazione — anche per riattivare Turni/Assistenze se li hai disattivati.',
    'Da qui accedi anche con le credenziali (sezione Account) quando le hai, e puoi rivedere questo tutorial in qualsiasi momento.',
  ],
}

/** La barra delle schede in basso, solo sulle schermate principali. */
function Guscio({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const schede = useSchede()
  const scheda = schede.find((s) => s.percorso === location.pathname)
  const { richiestaTutorial, segnaTutorialCompletato, impostaNomeCercato } = useStatoApp()
  const barra = useRef<HTMLDivElement>(null)
  const [tutorialGestito, setTutorialGestito] = useState(0)
  const [passiTutorial, setPassiTutorial] = useState<PassoTutorial[] | null>(null)

  // Il tutorial indica le schede: parte quando la barra è a schermo (al
  // primo avvio subito, da Impostazioni al tocco su "Rivedi").
  useEffect(() => {
    if (richiestaTutorial === tutorialGestito || !scheda || passiTutorial) return
    setTutorialGestito(richiestaTutorial)
    // Le aree si leggono dalla barra divisa per il numero di schede: nessun
    // riferimento da tenere per ogni singola icona.
    const area = (i: number) => () => {
      const r = barra.current?.getBoundingClientRect()
      if (!r) return null
      const larghezza = r.width / schede.length
      return new DOMRect(r.left + i * larghezza, r.top, larghezza, r.height)
    }
    setPassiTutorial([
      {
        titolo: 'Benvenuto in AmbuTurni!',
        descrizione:
          "Scrivi il tuo cognome (o nome): comparirà un'icona a forma di persona sui giorni in cui sei di turno, nel calendario del Piano turni. Puoi lasciarlo vuoto e impostarlo più avanti con la lente di ricerca.",
        onConfermaTesto: impostaNomeCercato,
      },
      ...schede.flatMap((s, i) => (DESCRIZIONE_TUTORIAL[s.percorso] ?? []).map((descrizione) => ({ area: area(i), titolo: s.titolo, descrizione }))),
    ])
  }, [richiestaTutorial, tutorialGestito, scheda, schede, passiTutorial, impostaNomeCercato])

  return (
    <ConBarraSchede.Provider value={scheda !== undefined}>
      {children}
      {passiTutorial && (
        <Tutorial
          passi={passiTutorial}
          onFine={() => {
            setPassiTutorial(null)
            segnaTutorialCompletato()
          }}
        />
      )}
      {scheda && (
        <Paper
          ref={barra}
          square
          elevation={0}
          sx={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 1100,
            borderTop: 1,
            borderColor: 'divider',
            pb: 'env(safe-area-inset-bottom)',
          }}
        >
          <BottomNavigation
            showLabels
            value={scheda.percorso}
            // replace: le schede non si accumulano nella cronologia, come in Flutter.
            onChange={(_, percorso: string) => void navigate(percorso, { replace: true })}
            sx={{ height: 64 }}
          >
            {schede.map((s) => (
              <BottomNavigationAction
                key={s.percorso}
                value={s.percorso}
                label={s.titolo}
                icon={s.percorso === scheda.percorso ? s.iconaScelta : s.icona}
                sx={{ minWidth: 0, px: 0.5, '& .MuiBottomNavigationAction-label': { fontSize: 12, whiteSpace: 'nowrap' } }}
              />
            ))}
          </BottomNavigation>
        </Paper>
      )}
    </ConBarraSchede.Provider>
  )
}

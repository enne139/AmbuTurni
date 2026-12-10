import Backup from '@mui/icons-material/Backup'
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlined'
import ChevronRight from '@mui/icons-material/ChevronRight'
import CloudOutlined from '@mui/icons-material/CloudOutlined'
import Download from '@mui/icons-material/Download'
import HandymanOutlined from '@mui/icons-material/HandymanOutlined'
import History from '@mui/icons-material/History'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import InstallMobileOutlined from '@mui/icons-material/InstallMobileOutlined'
import IosShare from '@mui/icons-material/IosShare'
import PaletteOutlined from '@mui/icons-material/PaletteOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlined'
import SchoolOutlined from '@mui/icons-material/SchoolOutlined'
import TableChartOutlined from '@mui/icons-material/TableChartOutlined'
import TableRowsOutlined from '@mui/icons-material/TableRowsOutlined'
import Tune from '@mui/icons-material/Tune'
import UploadFile from '@mui/icons-material/UploadFile'
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { esportaBackup, importaBackup } from '../../backup/backup'
import { esportaSemplificato, esportaServiziCsv } from '../../backup/esportazioni'
import { timestampFile } from '../../backup/formato'
import { ModuloCambiaPassword, ModuloLogin } from '../../componenti/Accesso'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Pagina } from '../../componenti/Pagina'
import { Sezione, SezioneApribile, SezioneLink } from '../../componenti/Sezione'
import { datiFlutterPresenti, db, importaDatiFlutter } from '../../db/client'
import type { StatoDb } from '../../db/worker'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useDati } from '../../dati/DatiContext'
import { useStatoApp, type PaginaPrincipale } from '../../stato/StatoApp'
import { TOOLS_DISPONIBILI } from '../../stato/tools'
import type { ModalitaTema } from '../../tema'
import { Backend, normalizzaUrl } from '../../utils/backend'
import { salvaFile, scegliFile } from '../../utils/file'
import { installa, useInstallazione } from '../../utils/installazione'
import { BACKEND_URL_DEFAULT, backendUrl, leggiBool, PREF, scriviPref } from '../../utils/prefs'

// Impostazioni (impostazioni_screen.dart): backup, navigazione, aspetto,
// campi dei servizi, tool attivi, backend condiviso e account.

interface Props {
  statoDb: StatoDb
  modalitaTema: ModalitaTema
  cambiaModalitaTema: (m: ModalitaTema) => void
  ricaricaPreferenze: () => void
}

export default function Impostazioni(p: Props) {
  const navigate = useNavigate()
  const anag = useAnagrafiche()
  const { toolAttivo } = useStatoApp()
  const visibili = anag.campiServizio.filter((c) => c.visibile).length
  const attivi = TOOLS_DISPONIBILI.filter((t) => toolAttivo(t.id)).length
  return (
    <Pagina titolo="Impostazioni" piena>
      <Box sx={{ py: 1, maxWidth: 760, width: '100%', mx: 'auto' }}>
        {!p.statoDb.persistente && (
          <Alert severity="warning" sx={{ mx: 2, mb: 1 }}>
            Questo browser non può salvare i dati: alla chiusura spariscono. Esporta un backup prima di uscire.
          </Alert>
        )}
        {p.statoDb.persistente && <AvvisoSpazio />}
        <SezioneInstallazione />
        <SezioneBackup ricaricaPreferenze={p.ricaricaPreferenze} />
        <Divider sx={{ my: 1.5 }} />
        <SezioneNavigazione />
        <Divider sx={{ my: 1.5 }} />
        <SezioneApribile icona={<PaletteOutlined />} titolo="Aspetto">
          <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
            "Sistema" segue il tema chiaro/scuro del device.
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={p.modalitaTema}
            onChange={(_, v: ModalitaTema | null) => v && p.cambiaModalitaTema(v)}
          >
            <ToggleButton value="sistema">Sistema</ToggleButton>
            <ToggleButton value="chiaro">Chiaro</ToggleButton>
            <ToggleButton value="scuro">Scuro</ToggleButton>
          </ToggleButtonGroup>
        </SezioneApribile>
        <Divider sx={{ my: 1.5 }} />
        {/* Pagina sua: ogni campo ha nome, tipo, valori e colori, troppo per stare qui. */}
        <SezioneLink
          icona={<Tune />}
          titolo="Campi dei servizi"
          contatore={`${visibili}/${anag.campiServizio.length}`}
          onClick={() => void navigate('/impostazioni/campi')}
        />
        <Divider sx={{ my: 1.5 }} />
        <SezioneTools contatore={`${attivi}/${TOOLS_DISPONIBILI.length}`} />
        <Divider sx={{ my: 1.5 }} />
        <SezioneBackend />
        <Divider sx={{ my: 1.5 }} />
        <SezioneAccount />
        <Divider sx={{ my: 1.5 }} />
        <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 12, py: 1 }}>
          AmbuTurni v{__VERSIONE_APP__} (React) · SQLite {p.statoDb.versioneSqlite}
        </Typography>
      </Box>
    </Pagina>
  )
}

/**
 * Il browser può cancellare i dati quando resta senza spazio, se non ha
 * concesso la persistenza (chiesta all'avvio in App.tsx). Per le app
 * installate di solito la concede.
 */
function AvvisoSpazio() {
  const [persistiti, setPersistiti] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistiti, () => {})
  }, [])
  if (persistiti !== false) return null
  return (
    <Alert severity="info" sx={{ mx: 2, mb: 1 }}>
      Il browser potrebbe cancellare i dati di AmbuTurni se resta senza spazio. Installa l'app ed esporta ogni tanto un
      backup.
    </Alert>
  )
}

function SezioneBackup({ ricaricaPreferenze }: { ricaricaPreferenze: () => void }) {
  const { conferma, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const [occupato, setOccupato] = useState(false)
  // Dati della versione Flutter nello stesso browser: al primo avvio si
  // importano da soli, dopo solo da qui (sostituiscono tutto).
  const [conFlutter, setConFlutter] = useState(false)
  useEffect(() => {
    datiFlutterPresenti().then(setConFlutter, () => {})
  }, [])

  async function importaFlutter() {
    const ok = await conferma({
      titolo: 'Importa dalla versione precedente',
      testo:
        "Sostituisce TUTTI i dati di questa versione con quelli della versione precedente salvati in questo browser. Se vuoi tenere quelli di adesso, prima esporta un backup.\n\nContinuare?",
      conferma: 'Importa',
      pericolo: true,
    })
    if (!ok) return
    await lavoro(async () => {
      await importaDatiFlutter()
      // Tutto è cambiato sotto l'app (anagrafiche, liste, stato salvato):
      // si riparte da capo come a un avvio.
      location.reload()
      return null
    })
  }

  async function lavoro(f: () => Promise<string | null>) {
    setOccupato(true)
    try {
      const esito = await f()
      if (esito) avvisa(esito)
    } catch (e) {
      avvisa(`Errore: ${messaggio(e)}`)
    } finally {
      setOccupato(false)
    }
  }

  async function importa() {
    // L'import cancella tutto: prima la conferma, poi la scelta del file.
    const ok = await conferma({
      titolo: 'Importa backup',
      testo: "L'import sovrascrive TUTTI i dati locali con quelli del file scelto. Questa operazione non è reversibile.\n\nContinuare?",
      conferma: 'Importa',
      pericolo: true,
    })
    if (!ok) return
    const testo = await scegliFile()
    if (testo === null) {
      avvisa('Import annullato.')
      return
    }
    await lavoro(async () => {
      const esito = await importaBackup(db, testo)
      datiCambiati()
      ricaricaPreferenze()
      return esito
    })
  }

  const secondario = { justifyContent: 'flex-start', color: 'text.secondary', borderColor: 'divider' }
  return (
    <Sezione icona={<Backup />} titolo="Backup / Ripristino">
      {occupato ? (
        <LinearProgress sx={{ my: 1 }} />
      ) : (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1.5}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<UploadFile />}
              onClick={() =>
                void lavoro(async () => {
                  salvaFile(await esportaBackup(db), `ambuturni_backup_${timestampFile()}.json`)
                  return 'Backup salvato.'
                })
              }
            >
              Esporta JSON
            </Button>
            <Button fullWidth variant="outlined" startIcon={<Download />} onClick={importa} sx={{ color: 'text.secondary', borderColor: 'divider' }}>
              Importa JSON
            </Button>
          </Stack>
          <Button
            variant="outlined"
            startIcon={<TableRowsOutlined />}
            sx={secondario}
            onClick={() =>
              void lavoro(async () => {
                const { contenuto, nome } = await esportaSemplificato(db)
                salvaFile(contenuto, nome)
                return 'Export leggibile salvato.'
              })
            }
          >
            Esporta JSON leggibile (turni e assistenze)
          </Button>
          <Button
            variant="outlined"
            startIcon={<TableChartOutlined />}
            sx={secondario}
            onClick={() =>
              void lavoro(async () => {
                const { contenuto, nome } = await esportaServiziCsv(db)
                salvaFile(contenuto, nome, 'text/csv;charset=utf-8')
                return 'Servizi esportati in CSV.'
              })
            }
          >
            Esporta servizi in CSV (Excel)
          </Button>
          {conFlutter && (
            <Button variant="outlined" startIcon={<History />} sx={secondario} onClick={() => void importaFlutter()}>
              Importa dalla versione precedente
            </Button>
          )}
        </Stack>
      )}
    </Sezione>
  )
}

/**
 * Installazione come app, in cima perché è la prima cosa da fare sul
 * telefono. Si vede solo nel browser quando installare si può: aperta come
 * app, o in un browser che non lo permette, la sezione non c'è.
 */
function SezioneInstallazione() {
  const stato = useInstallazione()
  if (stato === 'nessuna') return null
  return (
    <>
      <Sezione icona={<InstallMobileOutlined />} titolo="Installa l'app">
        <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
          Aperta dall'icona, AmbuTurni si apre a schermo intero e funziona anche senza rete.
        </Typography>
        {stato === 'pronta' ? (
          <Button fullWidth variant="contained" startIcon={<InstallMobileOutlined />} onClick={() => void installa()}>
            Installa AmbuTurni
          </Button>
        ) : (
          <Typography sx={{ fontSize: 14 }}>
            In Safari tocca <IosShare sx={{ fontSize: 18, verticalAlign: 'text-bottom' }} /> Condividi, poi «Aggiungi alla schermata Home».
          </Typography>
        )}
      </Sezione>
      <Divider sx={{ my: 1.5 }} />
    </>
  )
}

/** Riga con titolo, spiegazione e interruttore. */
function RigaInterruttore(p: { titolo: string; testo?: string; icona?: ReactNode; valore: boolean; onChange: (v: boolean) => void }) {
  return (
    <ButtonBase onClick={() => p.onChange(!p.valore)} sx={{ width: '100%', textAlign: 'left', display: 'flex', gap: 1.5, py: 0.75 }}>
      {p.icona && <Box sx={{ color: 'text.secondary', display: 'flex' }}>{p.icona}</Box>}
      <Box sx={{ flexGrow: 1 }}>
        <Typography sx={{ fontSize: 14 }}>{p.titolo}</Typography>
        {p.testo && (
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            {p.testo}
          </Typography>
        )}
      </Box>
      <Switch checked={p.valore} tabIndex={-1} />
    </ButtonBase>
  )
}

function SezioneNavigazione() {
  const s = useStatoApp()
  const n = s.navigazione
  return (
    <SezioneApribile icona={<HomeOutlined />} titolo="Navigazione">
      <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
        Pagina principale
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={n.paginaPrincipale}
        onChange={(_, v: PaginaPrincipale | null) => v && s.setPaginaPrincipale(v)}
      >
        <ToggleButton value="attivita" disabled={!n.attivitaStatisticheAttive}>
          Turni/Assistenze
        </ToggleButton>
        <ToggleButton value="tools">Tools</ToggleButton>
        <ToggleButton value="piano_turni" disabled={!n.pianoTurniInNavbar}>
          Piano turni
        </ToggleButton>
      </ToggleButtonGroup>
      <Box sx={{ mt: 1.5 }}>
        <RigaInterruttore
          titolo="Attività e Statistiche"
          testo="Disattiva se non usi la gestione turni/assistenze di questa app: nasconde anche le Statistiche, che le riguardano."
          valore={n.attivitaStatisticheAttive}
          onChange={s.setAttivitaStatisticheAttive}
        />
        <RigaInterruttore
          titolo="Piano turni nella barra di navigazione"
          testo="Sposta il tool Piano turni dalla tab Tools a una voce propria in basso, e lo imposta come pagina principale."
          valore={n.pianoTurniInNavbar}
          onChange={s.setPianoTurniInNavbar}
        />
        <ButtonBase onClick={s.richiediTutorial} sx={{ width: '100%', display: 'flex', gap: 1.5, py: 1.25, justifyContent: 'flex-start' }}>
          <SchoolOutlined sx={{ color: 'text.secondary' }} />
          <Typography sx={{ flexGrow: 1, fontSize: 14, textAlign: 'left' }}>Rivedi il tutorial di navigazione</Typography>
          <ChevronRight sx={{ color: 'text.disabled' }} />
        </ButtonBase>
      </Box>
    </SezioneApribile>
  )
}

function SezioneTools({ contatore }: { contatore: string }) {
  const { toolAttivo, setToolAttivo } = useStatoApp()
  return (
    <SezioneApribile icona={<HandymanOutlined />} titolo="Tools attivi" contatore={contatore}>
      {TOOLS_DISPONIBILI.map((t) => (
        <RigaInterruttore
          key={t.id}
          icona={t.icona}
          titolo={t.titolo}
          testo={t.sottotitolo}
          valore={toolAttivo(t.id)}
          onChange={(v) => setToolAttivo(t.id, v)}
        />
      ))}
    </SezioneApribile>
  )
}

function SezioneBackend() {
  const [url, setUrl] = useState(backendUrl)
  const [sync, setSync] = useState(() => leggiBool(PREF.syncFogliAttivo) ?? true)
  const [dialogo, setDialogo] = useState(false)
  return (
    <SezioneApribile icona={<CloudOutlined />} titolo="Backend condiviso">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75 }}>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 14 }}>Indirizzo del server</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12, wordBreak: 'break-all' }}>
            {url}
          </Typography>
        </Box>
        <Button variant="outlined" onClick={() => setDialogo(true)}>
          Cambia
        </Button>
      </Box>
      <RigaInterruttore
        titolo="Sincronizza fogli turni"
        testo="Scarica automaticamente i nuovi mesi salvati sul backend nel tool Piano turni."
        valore={sync}
        onChange={(v) => {
          setSync(v)
          scriviPref(PREF.syncFogliAttivo, v)
        }}
      />
      {dialogo && (
        <DialogoServer
          iniziale={url}
          chiudi={(nuovo) => {
            setDialogo(false)
            if (nuovo === null) return
            const valore = nuovo || BACKEND_URL_DEFAULT
            scriviPref(PREF.backendUrl, valore)
            setUrl(valore)
          }}
        />
      )}
    </SezioneApribile>
  )
}

/**
 * Prima di salvare verifica che il server risponda. Se non risponde il
 * pulsante diventa "Salva comunque" (potrebbe essere solo giù per poco);
 * cambiare l'indirizzo fa ripartire la verifica.
 */
function DialogoServer({ iniziale, chiudi }: { iniziale: string; chiudi: (url: string | null) => void }) {
  const [testo, setTesto] = useState(iniziale)
  const [verificando, setVerificando] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  async function salva() {
    const url = normalizzaUrl(testo)
    if (!url || errore) {
      chiudi(url)
      return
    }
    setVerificando(true)
    setErrore(null)
    const ok = await new Backend(url).verificaConnessione()
    if (ok) chiudi(url)
    else {
      setVerificando(false)
      setErrore('Il server non risponde a questo indirizzo.')
    }
  }

  return (
    <Dialog open onClose={() => !verificando && chiudi(null)} fullWidth maxWidth="xs">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void salva()
        }}
      >
        <DialogTitle>Server ospedali</DialogTitle>
        <DialogContent>
          <TextField
            sx={{ mt: 1 }}
            label="Indirizzo del server"
            type="url"
            autoComplete="off"
            disabled={verificando}
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value)
              setErrore(null)
            }}
          />
          {errore && (
            <Typography color="primary" sx={{ fontSize: 13, mt: 1 }}>
              {errore}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={verificando} onClick={() => chiudi(null)}>
            Annulla
          </Button>
          {verificando ? (
            <CircularProgress size={18} sx={{ mx: 2 }} />
          ) : (
            <Button type="submit">{errore ? 'Salva comunque' : 'Verifica e salva'}</Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  )
}

function SezioneAccount() {
  const { account, logout } = useStatoApp()
  const navigate = useNavigate()
  return (
    <SezioneApribile icona={<PersonOutline />} titolo="Account">
      {!account.token ? (
        <ModuloLogin />
      ) : account.deveCambiarePassword ? (
        // Anche da qui, non solo dai tool riservati: un login fatto in
        // Impostazioni deve chiedere il cambio obbligatorio.
        <ModuloCambiaPassword forzato />
      ) : (
        <Box>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', py: 1 }}>
            <CheckCircleOutline color="primary" />
            <Box>
              <Typography sx={{ fontSize: 14 }}>Accesso effettuato come {account.username}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                Sblocca Repository formazione e Archivio comunicati.
              </Typography>
            </Box>
          </Box>
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" onClick={() => void navigate('/impostazioni/password')}>
              Cambia password
            </Button>
            <Button onClick={logout}>Esci</Button>
          </Stack>
        </Box>
      )}
    </SezioneApribile>
  )
}

import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlined'
import CloudOutlined from '@mui/icons-material/CloudOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlined'
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ModuloCambiaPassword, ModuloLogin } from '../../componenti/Accesso'
import { RigaInterruttore, SezioneApribile } from '../../componenti/Sezione'
import { useStatoApp } from '../../stato/StatoApp'
import { Backend, indirizzoSicuro, normalizzaUrl } from '../../utils/backend'
import { BACKEND_URL_DEFAULT, backendUrl, leggiBool, PREF, scriviPref } from '../../utils/prefs'

// Sezioni Backend e Account delle Impostazioni: indirizzo del server
// condiviso (solo https) e accesso dell'utente.

export function SezioneBackend() {
  const { account, logout } = useStatoApp()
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
        testo="Scarica automaticamente i nuovi mesi salvati sul backend nel tool Piano turni. Serve l'accesso con un account."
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
            // Il token è del server di prima: mandarlo a un altro server lo
            // farebbe leggere a chi lo gestisce. Si esce, e si accede di nuovo.
            if (normalizzaUrl(valore) !== normalizzaUrl(url) && account.token) logout()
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
  const [nonSicuro, setNonSicuro] = useState(false)

  async function salva() {
    const url = normalizzaUrl(testo)
    if (url && !indirizzoSicuro(url)) {
      // Non si salva nemmeno con "Salva comunque": password e token
      // viaggerebbero in chiaro.
      setErrore(null)
      setNonSicuro(true)
      return
    }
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
              setNonSicuro(false)
            }}
          />
          {nonSicuro && (
            <Typography color="primary" sx={{ fontSize: 13, mt: 1 }}>
              Serve un indirizzo https://: con http password e accessi viaggiano in chiaro. Solo un server su questo computer (localhost) può usare http.
            </Typography>
          )}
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

export function SezioneAccount() {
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

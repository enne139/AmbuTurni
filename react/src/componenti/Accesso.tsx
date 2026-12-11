import LockOutlined from '@mui/icons-material/LockOutlined'
import PasswordOutlined from '@mui/icons-material/PasswordOutlined'
import { Box, Button, CircularProgress, Link, Stack, TextField, Typography } from '@mui/material'
import { useState, type ReactNode } from 'react'
import { Link as LinkRouter } from 'react-router'
import { useStatoApp } from '../stato/StatoApp'
import { messaggioErroreBackend } from '../utils/backend'

// Accesso ai contenuti riservati (widgets/accesso_richiesto.dart). Le
// credenziali le crea SOLO la pagina admin del backend, mai questa app: qui
// si accede, si cambia la propria password e si esce.

/**
 * Mostra il login se non si è dentro, il cambio password obbligatorio se
 * la password è ancora quella provvisoria, altrimenti il contenuto col token.
 */
export function AccessoRichiesto({ children }: { children: (token: string) => ReactNode }) {
  const { account } = useStatoApp()
  if (!account.token) {
    return (
      <Box sx={{ p: 3, display: 'grid', placeItems: 'center', flexGrow: 1 }}>
        <Box sx={{ width: '100%', maxWidth: 420 }}>
          <ModuloLogin />
        </Box>
      </Box>
    )
  }
  if (account.deveCambiarePassword) {
    return (
      <Box sx={{ p: 3, maxWidth: 420, mx: 'auto', width: '100%' }}>
        <ModuloCambiaPassword forzato />
      </Box>
    )
  }
  return <>{children(account.token)}</>
}

export function ModuloLogin() {
  const { login } = useStatoApp()
  const [utente, setUtente] = useState('')
  const [password, setPassword] = useState('')
  const [accedendo, setAccedendo] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [provato, setProvato] = useState(false)

  async function accedi() {
    setProvato(true)
    if (!utente.trim() || !password) return
    setAccedendo(true)
    setErrore(null)
    try {
      // Niente navigazione: lo stato dell'account cambia e chi mostra
      // questo modulo passa da solo al contenuto.
      await login(utente.trim(), password)
    } catch (e) {
      setAccedendo(false)
      setErrore(messaggioErroreBackend(e))
    }
  }

  return (
    <Stack
      component="form"
      spacing={1.5}
      onSubmit={(e) => {
        e.preventDefault()
        void accedi()
      }}
    >
      <Box sx={{ textAlign: 'center', color: 'text.disabled' }}>
        <LockOutlined sx={{ fontSize: 40 }} />
      </Box>
      <Typography color="text.secondary" sx={{ textAlign: 'center', pb: 1 }}>
        Contenuto riservato: accedi con le credenziali fornite dall'associazione.
      </Typography>
      <TextField
        label="Utente"
        autoComplete="username"
        disabled={accedendo}
        value={utente}
        onChange={(e) => setUtente(e.target.value)}
        error={provato && !utente.trim()}
        helperText={provato && !utente.trim() ? 'Campo richiesto' : undefined}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        disabled={accedendo}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={provato && !password}
        helperText={provato && !password ? 'Campo richiesto' : undefined}
      />
      {errore && (
        <Typography color="primary" sx={{ fontSize: 13 }}>
          {errore}
        </Typography>
      )}
      <Button type="submit" variant="contained" disabled={accedendo} sx={{ mt: 1 }}>
        {accedendo ? <CircularProgress size={18} color="inherit" /> : 'Accedi'}
      </Button>
      {/* L'account è il momento in cui i dati arrivano al server: l'informativa sta qui. */}
      <Typography color="text.secondary" sx={{ textAlign: 'center', fontSize: 12 }}>
        <Link component={LinkRouter} to="/impostazioni/privacy">
          Come usiamo i dati (privacy)
        </Link>
      </Typography>
    </Stack>
  )
}

/**
 * Cambio password. La password attuale la verifica sempre il server, anche
 * nel caso forzato: nessuna scorciatoia perché il token è appena stato emesso.
 */
export function ModuloCambiaPassword({ forzato, fatto }: { forzato: boolean; fatto?: () => void }) {
  const { cambiaPassword, logout } = useStatoApp()
  const [attuale, setAttuale] = useState('')
  const [nuova, setNuova] = useState('')
  const [ripetuta, setRipetuta] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [provato, setProvato] = useState(false)
  const erroreAttuale = !attuale ? 'Campo richiesto' : null
  const erroreNuova = nuova.length < 8 ? 'Almeno 8 caratteri' : null
  const erroreRipetuta = ripetuta !== nuova ? 'Le password non coincidono' : null

  async function salva() {
    setProvato(true)
    if (erroreAttuale || erroreNuova || erroreRipetuta) return
    setSalvando(true)
    setErrore(null)
    try {
      await cambiaPassword(attuale, nuova)
      fatto?.()
    } catch (e) {
      setSalvando(false)
      setErrore(messaggioErroreBackend(e))
    }
  }

  return (
    <Stack
      component="form"
      spacing={1.5}
      onSubmit={(e) => {
        e.preventDefault()
        void salva()
      }}
    >
      {forzato && (
        <>
          <Box sx={{ textAlign: 'center', color: 'text.disabled' }}>
            <PasswordOutlined sx={{ fontSize: 40 }} />
          </Box>
          <Typography color="text.secondary" sx={{ textAlign: 'center', pb: 1 }}>
            La password è ancora quella provvisoria assegnata dall'amministratore: impostane una nuova per continuare.
          </Typography>
        </>
      )}
      <TextField
        label="Password attuale"
        type="password"
        autoComplete="current-password"
        disabled={salvando}
        value={attuale}
        onChange={(e) => setAttuale(e.target.value)}
        error={provato && erroreAttuale !== null}
        helperText={provato ? erroreAttuale : undefined}
      />
      <TextField
        label="Nuova password (almeno 8 caratteri)"
        type="password"
        autoComplete="new-password"
        disabled={salvando}
        value={nuova}
        onChange={(e) => setNuova(e.target.value)}
        error={provato && erroreNuova !== null}
        helperText={provato ? erroreNuova : undefined}
      />
      <TextField
        label="Conferma nuova password"
        type="password"
        autoComplete="new-password"
        disabled={salvando}
        value={ripetuta}
        onChange={(e) => setRipetuta(e.target.value)}
        error={provato && erroreRipetuta !== null}
        helperText={provato ? erroreRipetuta : undefined}
      />
      {errore && (
        <Typography color="primary" sx={{ fontSize: 13 }}>
          {errore}
        </Typography>
      )}
      <Button type="submit" variant="contained" disabled={salvando} sx={{ mt: 1 }}>
        {salvando ? <CircularProgress size={18} color="inherit" /> : 'Cambia password'}
      </Button>
      {/* Mai un vicolo cieco per chi non vuole cambiarla adesso. */}
      {forzato && (
        <Button disabled={salvando} onClick={logout}>
          Esci
        </Button>
      )}
    </Stack>
  )
}

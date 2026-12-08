import ArrowBack from '@mui/icons-material/ArrowBack'
import { Alert, AppBar, Box, CircularProgress, Fab, IconButton, Toolbar, Typography } from '@mui/material'
import { createContext, useContext, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'

// Ogni schermata ha la sua barra in alto, come lo Scaffold di Flutter. La
// barra delle schede in basso la mette il guscio, solo sulle schermate
// principali: questo contesto dice alla pagina se c'è, per non finirci sotto.
export const ConBarraSchede = createContext(false)

/** Altezza della barra delle schede, compreso il bordo sicuro dei telefoni. */
export const ALTEZZA_SCHEDE = 'calc(64px + env(safe-area-inset-bottom))'

/**
 * Torna alla pagina precedente; se la pagina è stata aperta direttamente
 * (link, ricarica) non c'è una precedente nell'app e si va a [riserva].
 */
export function useIndietro(riserva = '/') {
  const navigate = useNavigate()
  const location = useLocation()
  return () => {
    if (location.key !== 'default') void navigate(-1)
    else void navigate(riserva, { replace: true })
  }
}

interface Props {
  titolo: ReactNode
  /** Mostra la freccia indietro; il valore è la pagina di riserva. */
  indietro?: string
  azioni?: ReactNode
  /** Contenuto sotto la barra, per esempio il selettore Turni/Assistenze. */
  sotto?: ReactNode
  fab?: { icona: ReactNode; etichetta: string; onClick: () => void }
  children: ReactNode
  /** Toglie il margine interno, per contenuti a tutta pagina (calendario, mappa). */
  piena?: boolean
}

export function Pagina({ titolo, indietro, azioni, sotto, fab, children, piena }: Props) {
  const torna = useIndietro(indietro)
  const conSchede = useContext(ConBarraSchede)
  const fondo = conSchede ? ALTEZZA_SCHEDE : 'env(safe-area-inset-bottom)'
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky" sx={{ pt: 'env(safe-area-inset-top)' }}>
        <Toolbar sx={{ gap: 0.5 }}>
          {indietro !== undefined && (
            <IconButton edge="start" onClick={torna} aria-label="Indietro">
              <ArrowBack />
            </IconButton>
          )}
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            {typeof titolo === 'string' ? (
              <Typography variant="h6" noWrap sx={{ fontWeight: 600, fontSize: 20 }}>
                {titolo}
              </Typography>
            ) : (
              titolo
            )}
          </Box>
          {azioni}
        </Toolbar>
        {sotto}
      </AppBar>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          // Spazio in fondo per la barra delle schede e per il pulsante +.
          pb: piena ? fondo : `calc(${fondo} + ${fab ? '88px' : '24px'})`,
          px: piena ? 0 : 2,
          pt: piena ? 0 : 1,
          width: '100%',
          maxWidth: piena ? undefined : 760,
          mx: 'auto',
        }}
      >
        {children}
      </Box>
      {fab && (
        <Fab
          aria-label={fab.etichetta}
          onClick={fab.onClick}
          sx={{ position: 'fixed', right: 16, bottom: `calc(${fondo} + 16px)`, zIndex: 1050 }}
        >
          {fab.icona}
        </Fab>
      )}
    </Box>
  )
}

/** Rotella al centro, per le pagine che stanno caricando. */
export function Caricamento() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
      <CircularProgress />
    </Box>
  )
}

export function Errore({ errore }: { errore: string }) {
  return (
    <Alert severity="error" sx={{ m: 2 }}>
      Errore: {errore}
    </Alert>
  )
}

/** Lista vuota: icona grande, titolo e suggerimento, come nelle liste Flutter. */
export function Vuoto({ icona, titolo, testo }: { icona: ReactNode; titolo: string; testo?: string }) {
  return (
    <Box sx={{ flexGrow: 1, display: 'grid', placeItems: 'center', textAlign: 'center', py: 6 }}>
      <Box>
        <Box sx={{ color: 'text.disabled', '& svg': { fontSize: 64 } }}>{icona}</Box>
        <Typography color="text.secondary" sx={{ mt: 2 }}>
          {titolo}
        </Typography>
        {testo && (
          <Typography color="text.disabled" sx={{ mt: 1, fontSize: 13 }}>
            {testo}
          </Typography>
        )}
      </Box>
    </Box>
  )
}

/** Titolo di sezione in rosso, come _Sezione/_label nei form Flutter. */
export function TitoloSezione({ children, azione }: { children: ReactNode; azione?: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, minHeight: 24 }}>
      <Typography color="primary" sx={{ fontWeight: 600, fontSize: 13 }}>
        {children}
      </Typography>
      {azione}
    </Box>
  )
}

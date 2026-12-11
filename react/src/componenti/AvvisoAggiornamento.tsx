import { Button, Snackbar } from '@mui/material'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Avviso "nuova versione": il service worker ha scaricato una release nuova e
 * aspetta. Si aggiorna quando lo decide l'utente, non a metà di un modulo.
 */
export default function AvvisoAggiornamento() {
  const {
    needRefresh: [daAggiornare, setDaAggiornare],
    updateServiceWorker,
  } = useRegisterSW()
  return (
    <Snackbar
      open={daAggiornare}
      message="È disponibile una nuova versione di AmbuTurni."
      // Sopra la barra delle schede, come gli avvisi di Dialoghi: prima la
      // copriva finché non si toccava Dopo.
      sx={{ bottom: { xs: 'calc(72px + env(safe-area-inset-bottom))' } }}
      action={
        <>
          <Button color="primary" size="small" onClick={() => updateServiceWorker()}>
            Aggiorna
          </Button>
          <Button color="inherit" size="small" onClick={() => setDaAggiornare(false)}>
            Dopo
          </Button>
        </>
      }
    />
  )
}

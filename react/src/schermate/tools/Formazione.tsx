import InfoOutlined from '@mui/icons-material/InfoOutlined'
import OpenInNew from '@mui/icons-material/OpenInNew'
import SchoolOutlined from '@mui/icons-material/SchoolOutlined'
import WifiOff from '@mui/icons-material/WifiOff'
import { Box, Button, CircularProgress, Typography } from '@mui/material'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AccessoRichiesto } from '../../componenti/Accesso'
import { Pagina } from '../../componenti/Pagina'
import { useStatoApp } from '../../stato/StatoApp'
import { Backend, messaggioErroreBackend, NonAutorizzato } from '../../utils/backend'

// Tool "Repository formazione" (repository_formazione_screen.dart): un solo
// link, impostato dall'admin sul backend. Contenuto riservato.

export default function Formazione() {
  return (
    <Pagina titolo="Repository formazione" indietro="/tools" piena>
      <AccessoRichiesto>{(token) => <Contenuto token={token} />}</AccessoRichiesto>
    </Pagina>
  )
}

type Stato = { stato: 'caricamento' } | { stato: 'errore'; errore: string } | { stato: 'pronto'; url: string | null }

function Contenuto({ token }: { token: string }) {
  const { logout } = useStatoApp()
  const [stato, setStato] = useState<Stato>({ stato: 'caricamento' })
  const [bloccato, setBloccato] = useState(false)

  const carica = useCallback(
    async (primaVolta: boolean) => {
      setStato({ stato: 'caricamento' })
      try {
        const url = await new Backend().getRepositoryFormazione(token)
        setStato({ stato: 'pronto', url })
        // Si apre da solo solo al primo caricamento, non a ogni "Riprova".
        // Il browser può bloccarlo (non segue un tocco): resta il pulsante.
        if (url && primaVolta) setBloccato(window.open(url, '_blank', 'noopener') === null)
      } catch (e) {
        // Token scaduto o revocato: si esce, e torna il modulo di accesso.
        if (e instanceof NonAutorizzato) logout()
        else setStato({ stato: 'errore', errore: messaggioErroreBackend(e) })
      }
    },
    [token, logout],
  )
  useEffect(() => {
    void carica(true)
  }, [carica])

  if (stato.stato === 'caricamento') {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', flexGrow: 1 }}>
        <CircularProgress />
      </Box>
    )
  }
  if (stato.stato === 'errore') {
    return (
      <Messaggio icona={<WifiOff />} testo={`Impossibile contattare il server condiviso.\n${stato.errore}`}>
        <Button variant="outlined" onClick={() => void carica(false)}>
          Riprova
        </Button>
      </Messaggio>
    )
  }
  if (!stato.url) {
    return (
      <Messaggio
        icona={<InfoOutlined />}
        testo={
          'Nessun repository di formazione configurato.\nChiedi a un amministratore di impostare il link dalla pagina admin del backend condiviso.'
        }
      />
    )
  }
  const url = stato.url
  return (
    <Messaggio icona={<SchoolOutlined />} colore="primary.main" testo={bloccato ? 'Il repository si apre nel browser.' : 'Il repository si è aperto nel browser.'}>
      <Button variant="contained" startIcon={<OpenInNew />} href={url} target="_blank" rel="noopener">
        {bloccato ? 'Apri' : 'Apri di nuovo'}
      </Button>
    </Messaggio>
  )
}

export function Messaggio(p: { icona: ReactNode; colore?: string; testo: string; children?: ReactNode }) {
  return (
    <Box sx={{ flexGrow: 1, display: 'grid', placeItems: 'center', p: 3 }}>
      <Box sx={{ textAlign: 'center', maxWidth: 420 }}>
        <Box sx={{ color: p.colore ?? 'text.disabled', '& svg': { fontSize: 48 } }}>{p.icona}</Box>
        <Typography color="text.secondary" sx={{ mt: 2, whiteSpace: 'pre-line' }}>
          {p.testo}
        </Typography>
        {p.children && <Box sx={{ mt: 2.5 }}>{p.children}</Box>}
      </Box>
    </Box>
  )
}

import ChevronRight from '@mui/icons-material/ChevronRight'
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp'
import { Box, ButtonBase, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'
import { COLORI } from '../tema'

// Sezioni di Impostazioni: intestazione rossa con icona, contatore
// facoltativo e freccia. Le sezioni poco usate restano chiuse.

function Intestazione(p: { icona: ReactNode; titolo: string; contatore?: string; coda: ReactNode; onClick?: () => void }) {
  const contenuto = (
    <>
      <Box sx={{ color: 'primary.main', display: 'flex', '& svg': { fontSize: 18 } }}>{p.icona}</Box>
      <Typography color="primary" sx={{ flexGrow: 1, fontWeight: 600, fontSize: 14 }}>
        {p.titolo}
      </Typography>
      {p.contatore && (
        <Box
          sx={{ px: 0.875, py: 0.25, borderRadius: 2.5, fontSize: 12, fontWeight: 600, color: 'primary.main', bgcolor: alpha(COLORI.primario, 0.15) }}
        >
          {p.contatore}
        </Box>
      )}
      <Box sx={{ color: 'text.disabled', display: 'flex' }}>{p.coda}</Box>
    </>
  )
  const sx = { width: '100%', display: 'flex', alignItems: 'center', gap: 1, pl: 2, pr: 1, py: 1.5, justifyContent: 'flex-start' }
  return p.onClick ? (
    <ButtonBase onClick={p.onClick} sx={sx}>
      {contenuto}
    </ButtonBase>
  ) : (
    <Box sx={sx}>{contenuto}</Box>
  )
}

/** Sezione sempre aperta. */
export function Sezione(p: { icona: ReactNode; titolo: string; children: ReactNode }) {
  return (
    <Box>
      <Intestazione icona={p.icona} titolo={p.titolo} coda={null} />
      <Box sx={{ px: 2, pb: 1.5 }}>{p.children}</Box>
    </Box>
  )
}

/** Sezione che si apre e si chiude toccando l'intestazione; chiusa all'inizio. */
export function SezioneApribile(p: { icona: ReactNode; titolo: string; contatore?: string; children: ReactNode }) {
  const [aperta, setAperta] = useState(false)
  return (
    <Box>
      <Intestazione
        icona={p.icona}
        titolo={p.titolo}
        contatore={p.contatore}
        coda={aperta ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
        onClick={() => setAperta(!aperta)}
      />
      {aperta && <Box sx={{ px: 2, pb: 1.5 }}>{p.children}</Box>}
    </Box>
  )
}

/** Voce che apre un'altra pagina. */
export function SezioneLink(p: { icona: ReactNode; titolo: string; contatore?: string; onClick: () => void }) {
  return <Intestazione icona={p.icona} titolo={p.titolo} contatore={p.contatore} coda={<ChevronRight />} onClick={p.onClick} />
}

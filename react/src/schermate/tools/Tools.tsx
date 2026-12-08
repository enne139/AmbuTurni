import ChevronRight from '@mui/icons-material/ChevronRight'
import { Box, Card, CardActionArea, Typography } from '@mui/material'
import { useNavigate } from 'react-router'
import { Pagina } from '../../componenti/Pagina'
import { useStatoApp } from '../../stato/StatoApp'
import { TOOL, TOOLS_DISPONIBILI } from '../../stato/tools'

// Tab Tools (tools_screen.dart): solo i tool attivati in Impostazioni.
// Piano turni sparisce da qui se è in navbar: sarebbe un doppione.

export default function Tools() {
  const navigate = useNavigate()
  const { toolAttivo, navigazione } = useStatoApp()
  const attivi = TOOLS_DISPONIBILI.filter((t) => toolAttivo(t.id)).filter(
    (t) => !(t.id === TOOL.pianoTurni && navigazione.pianoTurniInNavbar),
  )
  return (
    <Pagina titolo="Tools">
      {attivi.length === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center', p: 4 }}>
          Nessun tool attivo: abilitali da Impostazioni → Tools attivi.
        </Typography>
      ) : (
        <Box sx={{ py: 2, display: 'grid', gap: 1 }}>
          {attivi.map((t) => (
            <Card key={t.id}>
              <CardActionArea onClick={() => void navigate(t.percorso)} sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1.5 }}>
                <Box sx={{ color: 'primary.main', display: 'flex' }}>{t.icona}</Box>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography>{t.titolo}</Typography>
                  <Typography color="text.secondary" sx={{ fontSize: 14 }}>
                    {t.sottotitolo}
                  </Typography>
                </Box>
                <ChevronRight sx={{ color: 'text.secondary' }} />
              </CardActionArea>
            </Card>
          ))}
        </Box>
      )}
    </Pagina>
  )
}

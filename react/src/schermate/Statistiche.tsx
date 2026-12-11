import CalendarToday from '@mui/icons-material/CalendarToday'
import Check from '@mui/icons-material/Check'
import LocalHospitalOutlined from '@mui/icons-material/LocalHospitalOutlined'
import MedicalServicesOutlined from '@mui/icons-material/MedicalServicesOutlined'
import Schedule from '@mui/icons-material/Schedule'
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined'
import Timer from '@mui/icons-material/Timer'
import { Box, Card, Chip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { Caricamento, Errore, Pagina } from '../componenti/Pagina'
import { db } from '../db/client'
import { useAnagrafiche } from '../dati/Anagrafiche'
import { useCaricamento } from '../dati/DatiContext'
import { getStatistiche } from '../dati/helpers'
import { filtroEsistente, useRicordato } from '../stato/ricordato'
import { coloreDaHex, coloreLeggibile, COLORI } from '../tema'
import { formatOre } from '../utils/format'

// Statistiche con filtro per associazione (statistiche_screen.dart).

export default function Statistiche() {
  const anag = useAnagrafiche()
  const [filtroRicordato, setFiltro] = useRicordato<string | null>('statistiche.filtro', null)
  const filtro = filtroEsistente(filtroRicordato, anag)
  const caricamento = useCaricamento(() => getStatistiche(db, filtro), [filtro])

  const chip = (id: string | null, nome: string, colore: string | null) => {
    const accento = coloreDaHex(colore) ?? COLORI.primario
    const sel = filtro === id
    return (
      <Chip
        key={id ?? 'tutti'}
        label={nome}
        icon={sel ? <Check sx={{ color: `${accento} !important` }} /> : undefined}
        variant={sel ? 'filled' : 'outlined'}
        onClick={() => setFiltro(id)}
        aria-pressed={sel}
        sx={(t) => ({ flexShrink: 0, color: sel ? coloreLeggibile(accento, t) : 'text.secondary', bgcolor: sel ? alpha(accento, 0.25) : undefined })}
      />
    )
  }

  let contenuto: ReactNode
  if (caricamento.stato === 'caricamento') contenuto = <Caricamento />
  else if (caricamento.stato === 'errore') contenuto = <Errore errore={caricamento.errore} />
  else {
    const s = caricamento.dati
    contenuto = (
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        <Scheda etichetta="Turni" valore={String(s.totTurni)} icona={<CalendarToday />} />
        <Scheda etichetta="Servizi" valore={String(s.totServizi)} icona={<MedicalServicesOutlined />} />
        <Scheda etichetta="Ore turni" valore={formatOre(s.oreTurni)} icona={<Schedule />} />
        <Scheda etichetta="Assistenze" valore={String(s.totAssistenze)} icona={<LocalHospitalOutlined />} />
        <Scheda etichetta="Ore assist." valore={formatOre(s.oreAssistenze)} icona={<ScheduleOutlined />} />
        <Scheda etichetta="Ore totali" valore={formatOre(s.oreTurni + s.oreAssistenze)} icona={<Timer />} evidenzia />
      </Box>
    )
  }

  return (
    <Pagina titolo="Statistiche">
      <Box sx={{ pt: 1 }}>
        {anag.associazioni.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 2.5 }}>
            {chip(null, 'Tutti', null)}
            {anag.associazioni.map((a) => chip(a.id, a.nome, a.colore))}
          </Box>
        )}
        {contenuto}
      </Box>
    </Pagina>
  )
}

function Scheda(p: { etichetta: string; valore: string; icona: ReactNode; evidenzia?: boolean }) {
  return (
    <Card sx={{ p: 2 }}>
      <Box sx={{ color: p.evidenzia ? 'primary.main' : 'text.disabled', display: 'flex', '& svg': { fontSize: 22 } }}>{p.icona}</Box>
      <Typography sx={{ mt: 1, fontSize: 26, fontWeight: 700, color: p.evidenzia ? 'primary.main' : 'text.primary' }}>
        {p.valore}
      </Typography>
      <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.5 }}>
        {p.etichetta}
      </Typography>
    </Card>
  )
}

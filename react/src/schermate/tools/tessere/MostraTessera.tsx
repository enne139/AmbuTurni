import ArrowBack from '@mui/icons-material/ArrowBack'
import { Box, IconButton, Toolbar, Typography } from '@mui/material'
import { useEffect } from 'react'
import { useParams } from 'react-router'
import { Caricamento, useIndietro } from '../../../componenti/Pagina'
import { db } from '../../../db/client'
import { useCaricamento } from '../../../dati/DatiContext'
import { getTessere } from '../../../dati/helpers'
import { Codice } from './Codice'

// Tessera a schermo intero su fondo bianco, per il lettore. Il browser non
// può alzare la luminosità come l'app Flutter: almeno tiene lo schermo acceso.

export default function MostraTessera() {
  const { id } = useParams()
  const torna = useIndietro('/tools/tessere')
  const caricamento = useCaricamento(async () => (await getTessere(db)).find((t) => t.id === id) ?? null, [id])

  useEffect(() => {
    let blocco: WakeLockSentinel | null = null
    navigator.wakeLock?.request('screen').then(
      (b) => (blocco = b),
      () => {},
    )
    return () => void blocco?.release()
  }, [])

  const t = caricamento.stato === 'pronto' ? caricamento.dati : null
  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: '#fff', color: '#000', display: 'flex', flexDirection: 'column' }}>
      <Toolbar sx={{ gap: 1, pt: 'env(safe-area-inset-top)' }}>
        <IconButton edge="start" onClick={torna} sx={{ color: '#000' }} aria-label="Indietro">
          <ArrowBack />
        </IconButton>
        <Typography variant="h6" noWrap sx={{ fontWeight: 600 }}>
          {t?.nome ?? ''}
        </Typography>
      </Toolbar>
      <Box sx={{ flexGrow: 1, display: 'grid', placeItems: 'center', p: 3 }}>
        {caricamento.stato === 'caricamento' ? (
          <Caricamento />
        ) : !t ? (
          <Typography>Tessera non trovata.</Typography>
        ) : (
          <Box sx={{ width: '100%', textAlign: 'center' }}>
            <Codice tipo={t.tipo} valore={t.valore} />
            {/* Il valore scritto in grande, per chi lo deve digitare a mano. */}
            <Typography sx={{ mt: 3, fontSize: 20, letterSpacing: 1.5, fontVariantNumeric: 'tabular-nums', userSelect: 'text', wordBreak: 'break-all' }}>
              {t.valore}
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}

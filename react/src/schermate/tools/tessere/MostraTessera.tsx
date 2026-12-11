import ArrowBack from '@mui/icons-material/ArrowBack'
import Fullscreen from '@mui/icons-material/Fullscreen'
import FullscreenExit from '@mui/icons-material/FullscreenExit'
import Rotate90DegreesCwOutlined from '@mui/icons-material/Rotate90DegreesCwOutlined'
import { Box, IconButton, Toolbar, Tooltip, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Caricamento, useIndietro } from '../../../componenti/Pagina'
import { db } from '../../../db/client'
import { useCaricamento } from '../../../dati/DatiContext'
import { getTessere } from '../../../dati/helpers'
import { TIPO_TESSERA } from '../../../utils/tessere'
import { leggiBool, PREF, scriviPref } from '../../../utils/prefs'
import { Codice } from './Codice'

// Tessera a schermo intero su fondo bianco, per il lettore. Il browser non
// può alzare la luminosità come l'app Flutter: almeno tiene lo schermo acceso.
// Per facilitare la lettura (richiesta dell'utente del 2026-12-10): codice
// nitido e grande (Codice.tsx), schermo intero appena si apre, codice a barre
// ruotabile in orizzontale e un promemoria per la luminosità.

/** Spazio intorno al codice, in pixel CSS. */
const BORDO = 16
/** Spazio per il valore scritto sotto il codice. */
const RIGA_VALORE = 64

export default function MostraTessera() {
  const { id } = useParams()
  const torna = useIndietro('/tools/tessere')
  const caricamento = useCaricamento(async () => (await getTessere(db)).find((t) => t.id === id) ?? null, [id])
  const [orizzontale, setOrizzontale] = useState(() => leggiBool(PREF.tessereOrizzontale) ?? false)
  const schermoIntero = useSchermoIntero()

  // Schermo sempre acceso mentre si mostra la tessera. Uscendo prima che
  // il browser conceda il blocco, il blocco arrivato dopo si rilascia
  // subito: prima restava acceso fino alla chiusura dell'app.
  useEffect(() => {
    let blocco: WakeLockSentinel | null = null
    let smontato = false
    navigator.wakeLock?.request('screen').then(
      (b) => {
        if (smontato) void b.release()
        else blocco = b
      },
      () => {},
    )
    return () => {
      smontato = true
      void blocco?.release()
    }
  }, [])

  // Spazio libero per il codice, misurato: il codice si disegna su misura.
  const area = useRef<HTMLDivElement>(null)
  const [spazio, setSpazio] = useState({ larghezza: 0, altezza: 0 })
  useEffect(() => {
    const el = area.current
    if (!el) return
    const osservatore = new ResizeObserver(([voce]) =>
      setSpazio({ larghezza: voce.contentRect.width, altezza: voce.contentRect.height }),
    )
    osservatore.observe(el)
    return () => osservatore.disconnect()
  }, [])

  function ruota() {
    setOrizzontale(!orizzontale)
    scriviPref(PREF.tessereOrizzontale, !orizzontale)
  }

  const t = caricamento.stato === 'pronto' ? caricamento.dati : null
  const qr = t?.tipo === TIPO_TESSERA.qr
  // Ruotato, il codice a barre si allunga sull'altezza dello schermo; il QR non ha un verso.
  const ruotato = orizzontale && !qr
  const lungo = (ruotato ? spazio.altezza : spazio.larghezza) - 2 * BORDO
  const corto = (ruotato ? spazio.larghezza : spazio.altezza) - 2 * BORDO - RIGA_VALORE
  // Barre alte ma non quanto tutto lo schermo; il QR prende il lato più corto.
  const altezzaBarre = Math.max(80, Math.min(corto, ruotato ? 360 : Math.max(140, spazio.altezza * 0.4)))

  return (
    <Box sx={{ height: '100dvh', bgcolor: '#fff', color: '#000', display: 'flex', flexDirection: 'column' }}>
      <Toolbar sx={{ gap: 1, pt: 'env(safe-area-inset-top)' }}>
        <IconButton edge="start" onClick={torna} sx={{ color: '#000' }} aria-label="Indietro">
          <ArrowBack />
        </IconButton>
        <Typography variant="h6" noWrap sx={{ fontWeight: 600, flexGrow: 1 }}>
          {t?.nome ?? ''}
        </Typography>
        {t && !qr && (
          <Tooltip title={orizzontale ? 'Codice in verticale' : 'Codice in orizzontale'}>
            <IconButton onClick={ruota} sx={{ color: '#000' }} aria-label="Ruota il codice" aria-pressed={orizzontale}>
              <Rotate90DegreesCwOutlined />
            </IconButton>
          </Tooltip>
        )}
        {schermoIntero.possibile && (
          <Tooltip title={schermoIntero.attivo ? 'Esci dallo schermo intero' : 'Schermo intero'}>
            <IconButton onClick={schermoIntero.cambia} edge="end" sx={{ color: '#000' }} aria-label="Schermo intero">
              {schermoIntero.attivo ? <FullscreenExit /> : <Fullscreen />}
            </IconButton>
          </Tooltip>
        )}
      </Toolbar>
      <Box ref={area} sx={{ flexGrow: 1, position: 'relative', overflow: 'hidden' }}>
        {caricamento.stato === 'caricamento' ? (
          <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <Caricamento />
          </Box>
        ) : !t ? (
          <Typography sx={{ p: 3, textAlign: 'center' }}>Tessera non trovata.</Typography>
        ) : (
          spazio.larghezza > 0 && (
            // Il codice e il suo valore insieme, al centro; ruotati di 90° in orizzontale.
            <Box
              sx={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: `translate(-50%, -50%)${ruotato ? ' rotate(90deg)' : ''}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <Codice tipo={t.tipo} valore={t.valore} lunghezza={lungo} altezza={qr ? Math.min(lungo, corto) : altezzaBarre} />
              {/* Il valore scritto in grande, per chi lo deve digitare a mano. */}
              <Typography
                sx={{
                  mt: 2,
                  maxWidth: lungo,
                  fontSize: 20,
                  letterSpacing: 1.5,
                  fontVariantNumeric: 'tabular-nums',
                  userSelect: 'text',
                  wordBreak: 'break-all',
                  textAlign: 'center',
                }}
              >
                {t.valore}
              </Typography>
            </Box>
          )
        )}
      </Box>
      {t && (
        <Typography sx={{ color: 'text.secondary', fontSize: 13, textAlign: 'center', px: 2, pb: 'calc(12px + env(safe-area-inset-bottom))' }}>
          Alza la luminosità al massimo: il lettore legge meglio.
        </Typography>
      )}
    </Box>
  )
}

/**
 * Schermo intero (Fullscreen API) appena si apre la tessera: il tocco
 * sull'elenco conta come gesto dell'utente, che il browser chiede. Se il
 * browser rifiuta resta il pulsante. Su iPhone l'API non c'è (e aperta come
 * app dalla Home non serve). Uscendo dalla pagina si esce anche dallo schermo
 * intero.
 */
function useSchermoIntero() {
  const possibile = typeof document !== 'undefined' && document.fullscreenEnabled === true
  const [attivo, setAttivo] = useState(() => document.fullscreenElement !== null)

  useEffect(() => {
    const aggiorna = () => setAttivo(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', aggiorna)
    if (possibile && document.fullscreenElement === null) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
    }
    return () => {
      document.removeEventListener('fullscreenchange', aggiorna)
      if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => {})
    }
  }, [possibile])

  function cambia() {
    if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
  }

  return { possibile, attivo, cambia }
}

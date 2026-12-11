import { Box, Button, Card, TextField, Typography } from '@mui/material'
import { useEffect, useReducer, useRef, useState } from 'react'

// Tutorial a schermo intero (widgets/tutorial_overlay.dart): uno sfondo
// scuro con un "buco" sull'elemento spiegato e una card col testo. Niente
// librerie: un riquadro con un'ombra enorme fa da buco e basta.

export interface PassoTutorial {
  /**
   * Area da evidenziare, letta a ogni disegno così segue rotazioni e
   * ridimensionamenti. Assente: niente buco, card al centro (il primo
   * passo, che chiede il cognome, non ha ancora niente da indicare).
   */
  area?: () => DOMRect | null
  titolo: string
  descrizione: string
  /** Aggiunge un campo di testo; il valore arriva qui premendo "Continua". */
  onConfermaTesto?: (testo: string) => void
}

const SCURO = 'rgba(0, 0, 0, 0.78)'

/** La card del tutorial è un dialogo: i lettori di schermo leggono titolo e testo del passo. */
const ruoloDialogo = { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'tutorial-titolo', 'aria-describedby': 'tutorial-testo' } as const

export function Tutorial({ passi, onFine }: { passi: PassoTutorial[]; onFine: () => void }) {
  const [indice, setIndice] = useState(0)
  // Il testo sta qui e non nel passo: un nuovo disegno non lo perde.
  const [testo, setTesto] = useState('')
  const [, ridisegna] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    window.addEventListener('resize', ridisegna)
    return () => window.removeEventListener('resize', ridisegna)
  }, [])

  // Esc come "Salta", come per gli altri dialoghi.
  const fine = useRef(onFine)
  useEffect(() => {
    fine.current = onFine
  })
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => e.key === 'Escape' && fine.current()
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [])

  const passo = passi[indice]
  if (!passo) return null
  const chiedeTesto = passo.onConfermaTesto !== undefined

  const avanti = () => {
    if (passo.onConfermaTesto && testo.trim()) passo.onConfermaTesto(testo.trim())
    if (indice + 1 >= passi.length) onFine()
    else setIndice(indice + 1)
  }

  const contenuto = (centrata: boolean) => (
    <Box sx={{ textAlign: centrata ? 'center' : 'start' }}>
      <Typography id="tutorial-titolo" sx={{ fontSize: 16, fontWeight: 600 }}>
        {passo.titolo}
      </Typography>
      <Typography id="tutorial-testo" color="text.secondary" sx={{ mt: 1 }}>
        {passo.descrizione}
      </Typography>
      {chiedeTesto && (
        <TextField
          autoFocus
          fullWidth
          label="Cognome (o nome)"
          placeholder="Es. Rossi"
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') avanti()
          }}
          slotProps={{ htmlInput: { autoCapitalize: 'words' } }}
          sx={{ mt: 2 }}
        />
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 2 }}>
        <Button onClick={onFine}>Salta</Button>
        {!chiedeTesto && (
          <Typography color="text.disabled" sx={{ fontSize: 12 }}>
            {indice + 1}/{passi.length}
          </Typography>
        )}
        {/* Il fuoco entra nel tutorial: i lettori di schermo lo leggono subito. */}
        <Button variant="contained" onClick={avanti} autoFocus={!chiedeTesto}>
          {chiedeTesto ? 'Continua' : indice + 1 === passi.length ? 'Fine' : 'Avanti'}
        </Button>
      </Box>
    </Box>
  )

  const area = passo.area?.() ?? null
  if (!area) {
    // Senza buco un tocco sullo sfondo non va avanti: col campo di testo è
    // quasi sempre un tocco per chiudere la tastiera.
    return (
      <Box sx={{ position: 'fixed', inset: 0, zIndex: 1500, bgcolor: SCURO, display: 'grid', placeItems: 'center', px: 3 }}>
        <Card {...ruoloDialogo} sx={{ p: 2.5, maxWidth: 340, width: '100%' }}>
          {contenuto(true)}
        </Card>
      </Box>
    )
  }

  // Card sopra il buco se questo sta nella metà bassa (la barra delle
  // schede), sotto altrimenti; alta al massimo lo spazio che resta, così
  // su un telefono girato non esce dallo schermo.
  const sopra = area.top + area.height / 2 > window.innerHeight / 2
  const spazio = Math.max(120, sopra ? area.top - 16 - 16 : window.innerHeight - area.bottom - 16 - 16)
  return (
    // Tocco ovunque = avanti; blocca anche la barra vera sotto.
    <Box onClick={avanti} sx={{ position: 'fixed', inset: 0, zIndex: 1500 }}>
      <Box
        sx={{
          position: 'fixed',
          left: area.left - 6,
          top: area.top - 6,
          width: area.width + 12,
          height: area.height + 12,
          borderRadius: '14px',
          border: 2,
          borderColor: 'primary.main',
          boxShadow: `0 0 0 200vmax ${SCURO}`,
          pointerEvents: 'none',
        }}
      />
      <Card
        {...ruoloDialogo}
        onClick={(e) => e.stopPropagation()}
        sx={{
          position: 'fixed',
          left: 16,
          right: 16,
          mx: 'auto',
          maxWidth: 560,
          maxHeight: spazio,
          overflowY: 'auto',
          p: 2,
          ...(sopra ? { bottom: window.innerHeight - area.top + 16 } : { top: area.bottom + 16 }),
        }}
      >
        {contenuto(false)}
      </Card>
    </Box>
  )
}

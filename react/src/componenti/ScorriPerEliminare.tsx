import Delete from '@mui/icons-material/Delete'
import { Box } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useRef, useState, type ReactNode } from 'react'
import { COLORI } from '../tema'

// Trascinare verso sinistra per eliminare, come il Dismissible di Flutter.
// Oltre un terzo della larghezza si chiede conferma; altrimenti torna a posto.

export function ScorriPerEliminare({ children, conferma, onElimina }: { children: ReactNode; conferma: () => Promise<boolean>; onElimina: () => void }) {
  const [dx, setDx] = useState(0)
  const [animato, setAnimato] = useState(false)
  const inizio = useRef<{ x: number; y: number; orizzontale: boolean | null } | null>(null)
  const box = useRef<HTMLDivElement>(null)

  async function rilascia() {
    const larghezza = box.current?.offsetWidth ?? 1
    inizio.current = null
    setAnimato(true)
    if (-dx > larghezza / 3) {
      setDx(-larghezza)
      if (await conferma()) {
        onElimina()
        return
      }
    }
    setDx(0)
  }

  return (
    <Box ref={box} sx={{ position: 'relative', mb: 1.25, touchAction: 'pan-y' }}>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          borderRadius: '12px',
          bgcolor: alpha(COLORI.primario, 0.8),
          display: dx < 0 ? 'flex' : 'none',
          alignItems: 'center',
          justifyContent: 'flex-end',
          pr: 2.5,
          color: '#fff',
        }}
      >
        <Delete />
      </Box>
      <Box
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return
          setAnimato(false)
          inizio.current = { x: e.clientX, y: e.clientY, orizzontale: null }
        }}
        onPointerMove={(e) => {
          const s = inizio.current
          if (!s) return
          const mx = e.clientX - s.x
          const my = e.clientY - s.y
          // Si decide la direzione ai primi pixel: in verticale si scorre la lista.
          if (s.orizzontale === null && Math.abs(mx) + Math.abs(my) > 8) s.orizzontale = Math.abs(mx) > Math.abs(my)
          if (s.orizzontale) setDx(Math.min(0, mx))
        }}
        onPointerUp={() => inizio.current && void rilascia()}
        onPointerCancel={() => {
          inizio.current = null
          setAnimato(true)
          setDx(0)
        }}
        sx={{ transform: `translateX(${dx}px)`, transition: animato ? 'transform .2s' : 'none', position: 'relative' }}
      >
        {children}
      </Box>
    </Box>
  )
}

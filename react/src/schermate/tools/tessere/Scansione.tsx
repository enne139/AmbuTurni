import Close from '@mui/icons-material/Close'
import { Box, Dialog, IconButton, Toolbar, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { creaRilevatore, type Rilevatore } from '../../../utils/rilevatoreCodici'
import { tipoDaFormato } from '../../../utils/tessere'

// Lettura del codice con la fotocamera (tessera_scan_screen.dart). Il
// rilevatore è quello del browser o, dove manca, ZXing in WebAssembly
// (utils/rilevatoreCodici.ts): il pulsante manca solo senza fotocamera, e
// allora il codice si digita.

export const scansionePossibile = () => !!navigator.mediaDevices?.getUserMedia

export function Scansione({ chiudi }: { chiudi: (esito: { valore: string; tipo: string | null } | null) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [errore, setErrore] = useState<string | null>(null)
  // [chiudi] arriva come funzione nuova a ogni render del modulo: in un ref,
  // così un render del genitore non spegne e riaccende la fotocamera.
  const chiudiRef = useRef(chiudi)
  useEffect(() => {
    chiudiRef.current = chiudi
  })

  useEffect(() => {
    let flusso: MediaStream | null = null
    let attivo = true
    let timer = 0
    let rilevatore: Rilevatore | null = null

    async function avvia() {
      try {
        rilevatore = await creaRilevatore()
      } catch {
        if (attivo) setErrore('Non riesco a caricare il lettore dei codici. Riprova con la rete attiva.')
        return
      }
      // Chiuso mentre si caricava il lettore (WebAssembly, qualche secondo):
      // la richiesta del permesso comparirebbe dopo la chiusura.
      if (!attivo) return
      try {
        // 1280 di larghezza se c'è: le barre sottili dei codici 1D a bassa
        // risoluzione non si leggono.
        const aperto = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
        // Chiuso mentre si aspettava il permesso: la fotocamera va spenta
        // subito, la pulizia è già passata.
        if (!attivo || !video.current) {
          aperto.getTracks().forEach((t) => t.stop())
          return
        }
        flusso = aperto
        video.current.srcObject = flusso
        await video.current.play()
        cerca()
      } catch {
        if (attivo) setErrore('Non riesco ad aprire la fotocamera. Controlla il permesso nelle impostazioni del browser.')
      }
    }
    // Un frame ogni 200 ms basta, e la prima lettura valida chiude.
    function cerca() {
      timer = window.setTimeout(async () => {
        if (!attivo || !video.current || !rilevatore) return
        try {
          const letti = await rilevatore.detect(video.current)
          const buono = letti.find((c) => c.rawValue)
          if (buono && attivo) {
            attivo = false
            chiudiRef.current({ valore: buono.rawValue, tipo: tipoDaFormato(buono.format) })
            return
          }
        } catch {
          // Un frame non ancora pronto: si riprova al prossimo.
        }
        cerca()
      }, 200)
    }
    void avvia()
    return () => {
      attivo = false
      clearTimeout(timer)
      flusso?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <Dialog fullScreen open onClose={() => chiudi(null)}>
      <Toolbar sx={{ gap: 1, pt: 'env(safe-area-inset-top)' }}>
        <IconButton edge="start" onClick={() => chiudi(null)} aria-label="Chiudi">
          <Close />
        </IconButton>
        <Typography variant="h6">Inquadra il codice</Typography>
      </Toolbar>
      <Box sx={{ position: 'relative', flexGrow: 1, bgcolor: '#000', display: 'grid', placeItems: 'center' }}>
        {errore ? (
          <Typography sx={{ color: '#fff', p: 3, textAlign: 'center' }}>{errore}</Typography>
        ) : (
          <>
            <video ref={video} muted playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            {/* Riquadro di mira: non cambia la lettura, aiuta a centrare. */}
            <Box sx={{ position: 'relative', width: 260, height: 160, border: '3px solid #fff', borderRadius: 3, pointerEvents: 'none' }} />
          </>
        )}
      </Box>
    </Dialog>
  )
}

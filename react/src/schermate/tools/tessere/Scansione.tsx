import Close from '@mui/icons-material/Close'
import { Box, Dialog, IconButton, Toolbar, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { tipoDaFormato } from '../../../utils/tessere'

// Lettura del codice con la fotocamera (tessera_scan_screen.dart), con il
// BarcodeDetector del browser (Chrome e WebView Android). Dove manca, il
// pulsante non compare e il codice si digita.

interface CodiceLetto {
  rawValue: string
  format: string
}
interface Rilevatore {
  detect(sorgente: HTMLVideoElement): Promise<CodiceLetto[]>
}
type CostruttoreRilevatore = new (opzioni?: { formats: string[] }) => Rilevatore

const costruttore = () => (window as unknown as { BarcodeDetector?: CostruttoreRilevatore }).BarcodeDetector

export const scansionePossibile = () => costruttore() !== undefined && !!navigator.mediaDevices?.getUserMedia

export function Scansione({ chiudi }: { chiudi: (esito: { valore: string; tipo: string | null } | null) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    let flusso: MediaStream | null = null
    let attivo = true
    let timer = 0
    const Costruttore = costruttore()
    if (!Costruttore) return
    const rilevatore = new Costruttore({ formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'code_93', 'codabar'] })

    async function avvia() {
      try {
        flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!attivo || !video.current) return
        video.current.srcObject = flusso
        await video.current.play()
        cerca()
      } catch {
        setErrore('Non riesco ad aprire la fotocamera. Controlla il permesso nelle impostazioni del browser.')
      }
    }
    // Un frame ogni 200 ms basta, e la prima lettura valida chiude.
    function cerca() {
      timer = window.setTimeout(async () => {
        if (!attivo || !video.current) return
        try {
          const letti = await rilevatore.detect(video.current)
          const buono = letti.find((c) => c.rawValue)
          if (buono && attivo) {
            attivo = false
            chiudi({ valore: buono.rawValue, tipo: tipoDaFormato(buono.format) })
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
  }, [chiudi])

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

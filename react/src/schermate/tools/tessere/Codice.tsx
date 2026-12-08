import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { etichettaTipoTessera, TIPO_TESSERA } from '../../../utils/tessere'

// Disegna il codice di una tessera: QR con qrcode, gli altri con jsbarcode.
// Un valore che non va col tipo (possibile dopo un import) mostra un
// messaggio invece di rompere la schermata.

const FORMATO: Record<string, string> = { code128: 'CODE128', ean13: 'EAN13', ean8: 'EAN8' }

export function Codice({ tipo, valore }: { tipo: string; valore: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [errore, setErrore] = useState(false)

  useEffect(() => {
    setErrore(false)
    if (tipo === TIPO_TESSERA.qr) {
      QRCode.toDataURL(valore, { margin: 1, width: 520 }).then(setQr, () => setErrore(true))
      return
    }
    if (!svg.current) return
    try {
      JsBarcode(svg.current, valore, { format: FORMATO[tipo] ?? 'CODE128', displayValue: false, margin: 0, height: 140, width: 3 })
    } catch {
      setErrore(true)
    }
  }, [tipo, valore])

  if (errore) return <Typography sx={{ color: 'red' }}>Codice non valido per {etichettaTipoTessera(tipo)}</Typography>
  if (tipo === TIPO_TESSERA.qr) return qr ? <img src={qr} alt={valore} style={{ width: 260, height: 260, imageRendering: 'pixelated' }} /> : null
  return <svg ref={svg} style={{ width: '100%', maxWidth: 520, height: 140 }} preserveAspectRatio="none" />
}

import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { etichettaTipoTessera, misuraNitida, TIPO_TESSERA } from '../../../utils/tessere'

// Disegna il codice di una tessera per farlo leggere a un lettore: QR con
// qrcode, gli altri con jsbarcode. Un valore che non va col tipo (possibile
// dopo un import) mostra un messaggio invece di rompere la schermata.
//
// Per la lettura conta la nitidezza: ogni modulo (la barra o il quadratino
// più sottile) occupa un numero intero di pixel veri dello schermo, quindi
// niente bordi sfumati né barre di spessore diverso. Prima il codice a barre
// veniva stirato a tutta la larghezza, e i moduli cadevano su frazioni di
// pixel. Intorno c'è il margine bianco che chiedono gli standard.

const FORMATO: Record<string, string> = { code128: 'CODE128', ean13: 'EAN13', ean8: 'EAN8' }
/** Margine bianco in moduli: 10 per Code 128, 11 e 7 per EAN; 12 basta per tutti. */
const MARGINE_BARRE = 12
/** Margine bianco del QR in moduli, come da standard. */
const MARGINE_QR = 4

/**
 * `lunghezza`: spazio in pixel CSS per la lunghezza del codice a barre (o il
 * lato del QR); `altezza`: spazio per l'altezza delle barre (o il lato del QR).
 */
export function Codice({ tipo, valore, lunghezza, altezza }: { tipo: string; valore: string; lunghezza: number; altezza: number }) {
  const svg = useRef<SVGSVGElement>(null)
  const [qr, setQr] = useState<{ src: string; lato: number } | null>(null)
  const [moduli, setModuli] = useState(0)
  const [errore, setErrore] = useState(false)
  const pixelRatio = window.devicePixelRatio || 1

  useEffect(() => {
    setErrore(false)
    if (tipo === TIPO_TESSERA.qr) {
      // Valore o misura cambiati prima che il disegno finisca: quello
      // vecchio, arrivato dopo, non sostituisce il nuovo.
      let valido = true
      try {
        const lato = QRCode.create(valore).modules.size + 2 * MARGINE_QR
        const { css, pixelPerModulo } = misuraNitida(lato, Math.min(lunghezza, altezza), pixelRatio)
        QRCode.toDataURL(valore, { margin: MARGINE_QR, scale: Math.max(1, pixelPerModulo) }).then(
          (src) => valido && setQr({ src, lato: css }),
          () => valido && setErrore(true),
        )
      } catch {
        setErrore(true)
      }
      return () => {
        valido = false
      }
    }
    // Tipo sconosciuto (da un backup di una versione più nuova): prima si
    // disegnava un Code 128, che sembrava valido ma il lettore non leggeva.
    if (!Object.hasOwn(FORMATO, tipo)) {
      setErrore(true)
      return
    }
    if (!svg.current) return
    try {
      // Un'unità per modulo: la larghezza del disegno è il numero di moduli.
      JsBarcode(svg.current, valore, { format: FORMATO[tipo], displayValue: false, margin: MARGINE_BARRE, height: 100, width: 1 })
      setModuli(svg.current.viewBox.baseVal.width)
    } catch {
      setErrore(true)
    }
  }, [tipo, valore, lunghezza, altezza, pixelRatio])

  if (errore) return <Typography sx={{ color: 'red' }}>Codice non valido per {etichettaTipoTessera(tipo)}</Typography>
  if (tipo === TIPO_TESSERA.qr) {
    return qr ? <img src={qr.src} alt={valore} style={{ display: 'block', width: qr.lato, height: qr.lato, imageRendering: 'pixelated' }} /> : null
  }
  // Se il codice non ci sta nemmeno a un pixel per modulo (valore lunghissimo),
  // meglio stirato che tagliato.
  const larghezza = moduli > 0 ? Math.min(misuraNitida(moduli, lunghezza, pixelRatio).css, lunghezza) : 0
  return (
    <svg
      ref={svg}
      shapeRendering="crispEdges"
      preserveAspectRatio="none"
      style={{ display: 'block', width: larghezza, height: altezza }}
    />
  )
}

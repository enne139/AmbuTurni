// Tipi di codice delle tessere (lib/utils/tessere_tipi.dart). Sono le
// stringhe salvate nella colonna `tipo`: cambiarle romperebbe le tessere.
// code128 è il default perché accetta quasi qualsiasi testo.

export const TIPO_TESSERA = { code128: 'code128', ean13: 'ean13', ean8: 'ean8', qr: 'qr' } as const

export const TIPI_TESSERA: string[] = [TIPO_TESSERA.code128, TIPO_TESSERA.ean13, TIPO_TESSERA.ean8, TIPO_TESSERA.qr]

export function etichettaTipoTessera(tipo: string): string {
  switch (tipo) {
    case TIPO_TESSERA.code128: return 'Code 128'
    case TIPO_TESSERA.ean13: return 'EAN-13'
    case TIPO_TESSERA.ean8: return 'EAN-8'
    case TIPO_TESSERA.qr: return 'QR'
    // Un backup di una versione più nuova può avere un tipo sconosciuto.
    default: return tipo
  }
}

/** Gli EAN sono cifre di lunghezza fissa (la cifra di controllo si può omettere); gli altri qualsiasi testo. */
export function valoreValidoPerTipo(tipo: string, valore: string): boolean {
  if (!valore) return false
  switch (tipo) {
    case TIPO_TESSERA.ean13: return /^\d{12,13}$/.test(valore)
    case TIPO_TESSERA.ean8: return /^\d{7,8}$/.test(valore)
    case TIPO_TESSERA.code128:
    case TIPO_TESSERA.qr: return true
    default: return false
  }
}

/** Simbologia letta da BarcodeDetector nel tipo salvato; i 1D generici diventano Code 128. */
export function tipoDaFormato(formato: string): string | null {
  switch (formato) {
    case 'ean_13': return TIPO_TESSERA.ean13
    case 'ean_8': return TIPO_TESSERA.ean8
    case 'qr_code': return TIPO_TESSERA.qr
    case 'code_128':
    case 'code_39':
    case 'code_93':
    case 'codabar': return TIPO_TESSERA.code128
    default: return null
  }
}

/**
 * Moduli interi in pixel veri: quanti ne stanno in `spazio` pixel CSS, almeno 1.
 * Restituisce la misura in pixel CSS e il numero di pixel veri per modulo
 * (0 se il codice non ci sta nemmeno a un pixel per modulo).
 */
export function misuraNitida(moduli: number, spazio: number, pixelRatio: number): { css: number; pixelPerModulo: number } {
  const pixelPerModulo = Math.floor((spazio * pixelRatio) / moduli)
  return { css: (moduli * Math.max(1, pixelPerModulo)) / pixelRatio, pixelPerModulo }
}

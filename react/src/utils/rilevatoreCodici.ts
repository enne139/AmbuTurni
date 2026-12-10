// Lettore dei codici a barre e QR per la scansione delle tessere
// (tessera_scan_screen.dart, che usa mobile_scanner). Usa il BarcodeDetector
// del browser dove c'è e sa leggere qualcosa (Chrome su Android e su macOS).
// Altrove (iPhone, Firefox, Chrome su Windows e Linux) usa la stessa API fatta
// con ZXing in WebAssembly (pacchetto barcode-detector), caricata solo quando
// serve. Il .wasm lo serve l'app, non il CDN predefinito del pacchetto: così
// la scansione funziona anche offline (il .wasm è nel precache del service
// worker). zxing-wasm è una dipendenza diretta solo per prendere il .wasm, e
// deve restare alla versione che chiede barcode-detector: un .wasm diverso da
// quello che il suo JavaScript si aspetta non funziona (lo controlla un test).

export interface CodiceLetto {
  rawValue: string
  format: string
}

export interface Rilevatore {
  detect(sorgente: HTMLVideoElement): Promise<CodiceLetto[]>
}

interface CostruttoreNativo {
  new (): Rilevatore
  getSupportedFormats?: () => Promise<string[]>
}

async function formatiNativi(costruttore: CostruttoreNativo): Promise<string[]> {
  try {
    return (await costruttore.getSupportedFormats?.()) ?? []
  } catch {
    return []
  }
}

/** Il rilevatore, senza elenco di formati: li cerca tutti, come mobile_scanner in Flutter. */
export async function creaRilevatore(): Promise<Rilevatore> {
  const nativo = (globalThis as { BarcodeDetector?: CostruttoreNativo }).BarcodeDetector
  // Su Android senza Google Play Services il costruttore c'è ma non legge
  // niente: lo dice l'elenco vuoto dei formati.
  if (nativo && (await formatiNativi(nativo)).length > 0) return new nativo()
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({
    overrides: { locateFile: (percorso: string, prefisso: string) => (percorso.endsWith('.wasm') ? wasm : prefisso + percorso) },
  })
  return new BarcodeDetector()
}

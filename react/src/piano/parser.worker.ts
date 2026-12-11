import { parsePianoMensile } from './pianoMensile'

// Decodifica del foglio fuori dal thread della pagina: un XLSX con una
// trentina di schede bloccherebbe l'interfaccia per un attimo (in Flutter
// lo stesso lavoro va in compute()).
self.onmessage = (e: MessageEvent<ArrayBuffer>) => {
  try {
    const piano = parsePianoMensile(new Uint8Array(e.data))
    self.postMessage({ ok: true, piano: piano.toMap(), meseIncerto: piano.meseIncerto })
  } catch (errore) {
    self.postMessage({ ok: false, errore: errore instanceof Error ? errore.message : String(errore) })
  }
}

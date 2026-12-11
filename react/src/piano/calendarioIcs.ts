import { zlibSync } from 'fflate'
import { due } from '../utils/format'

// File calendario .ics (RFC 5545) per il Piano turni
// (lib/utils/calendario_ics.dart): un turno o tutti i turni del mese di un
// volontario, da importare in blocco.

export interface EventoCalendario {
  titolo: string
  inizio: Date
  fine: Date
}

const formato = (d: Date) => `${String(d.getFullYear()).padStart(4, '0')}${due(d.getMonth() + 1)}${due(d.getDate())}T${due(d.getHours())}${due(d.getMinutes())}${due(d.getSeconds())}`
const formatoUtc = (d: Date) =>
  `${String(d.getUTCFullYear()).padStart(4, '0')}${due(d.getUTCMonth() + 1)}${due(d.getUTCDate())}T${due(d.getUTCHours())}${due(d.getUTCMinutes())}${due(d.getUTCSeconds())}`
/** Escape del testo (RFC 5545 3.3.11). Anche "\r": da solo, o in "\r\n", avrebbe chiuso la riga e aggiunto proprietà al calendario. */
const escape = (s: string) => s.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r\n|\r|\n/g, '\\n')

/**
 * Piega una riga oltre i 75 ottetti (RFC 5545 3.1): le righe seguenti
 * iniziano con uno spazio. Si taglia tra un carattere e l'altro, mai in
 * mezzo ai byte UTF-8 di una lettera accentata.
 */
function piega(riga: string): string {
  const codifica = new TextEncoder()
  if (codifica.encode(riga).length <= 75) return riga
  const parti: string[] = []
  let corrente = ''
  let ottetti = 0
  for (const c of riga) {
    const n = codifica.encode(c).length
    // La prima riga ha 75 ottetti; le altre 74 più lo spazio iniziale.
    if (ottetti + n > (parti.length === 0 ? 75 : 74)) {
      parti.push(corrente)
      corrente = ''
      ottetti = 0
    }
    corrente += c
    ottetti += n
  }
  parti.push(corrente)
  return parti.join('\r\n ')
}
/**
 * Titolo ridotto a lettere e cifre: nell'UID niente caratteri da escapare.
 * Resta inizio + titolo, senza la fine: è l'UID della versione Flutter e
 * degli eventi già importati, e cambiarlo li duplicherebbe al prossimo
 * import. Due turni con stesso inizio e stesso titolo non capitano: le
 * assistenze hanno la descrizione nel titolo (titoloEvento).
 */
const uid = (e: EventoCalendario) => `${formato(e.inizio)}-${e.titolo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@ambuturni`

/**
 * Orari "floating" (senza fuso): l'ora dell'orologio, come nell'app
 * Android. UID fisso (inizio + titolo): reimportare lo stesso mese aggiorna
 * gli eventi invece di duplicarli, nelle app che rispettano l'UID.
 */
export function generaIcs(eventi: EventoCalendario[], adesso = new Date()): string {
  const dtstamp = `${formatoUtc(adesso)}Z`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AmbuTurni//IT',
    ...eventi.flatMap((e) => ['BEGIN:VEVENT', `UID:${uid(e)}`, `DTSTAMP:${dtstamp}`, `DTSTART:${formato(e.inizio)}`, `DTEND:${formato(e.fine)}`, `SUMMARY:${escape(e.titolo)}`, 'END:VEVENT']),
    'END:VCALENDAR',
  ]
    .map(piega)
    // Ogni riga, anche l'ultima, finisce con CRLF (RFC 5545 3.1).
    .join('\r\n') + '\r\n'

}

/**
 * Indirizzo del backend che rimanda il file come text/calendar
 * (backend/calendario.go). Sui telefoni iOS propone "Aggiungi al
 * calendario" solo per una vera risposta HTTP, e una GET è l'unica
 * richiesta che arriva intatta anche fuori dalla web app installata. Il
 * file viaggia nell'indirizzo compresso con zlib, in base64url senza
 * padding: in chiaro un mese supererebbe gli 8 KB della riga di nginx.
 */
export function urlCalendarioBackend(backendUrl: string, ics: string, nomeFile: string, scarica = false): string {
  const compresso = zlibSync(new TextEncoder().encode(ics))
  let binario = ''
  for (const b of compresso) binario += String.fromCharCode(b)
  const d = btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  const parametri = new URLSearchParams({ d, nome: nomeFile, ...(scarica ? { scarica: '1' } : {}) })
  return `${backendUrl.replace(/\/+$/, '')}/api/calendario.ics?${parametri}`
}

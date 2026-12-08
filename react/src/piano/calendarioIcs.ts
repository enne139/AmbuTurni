import { zlibSync } from 'fflate'

// File calendario .ics (RFC 5545) per il Piano turni
// (lib/utils/calendario_ics.dart): un turno o tutti i turni del mese di un
// volontario, da importare in blocco.

export interface EventoCalendario {
  titolo: string
  inizio: Date
  fine: Date
}

const due = (n: number) => String(n).padStart(2, '0')
const formato = (d: Date) => `${String(d.getFullYear()).padStart(4, '0')}${due(d.getMonth() + 1)}${due(d.getDate())}T${due(d.getHours())}${due(d.getMinutes())}${due(d.getSeconds())}`
const formatoUtc = (d: Date) =>
  `${String(d.getUTCFullYear()).padStart(4, '0')}${due(d.getUTCMonth() + 1)}${due(d.getUTCDate())}T${due(d.getUTCHours())}${due(d.getUTCMinutes())}${due(d.getUTCSeconds())}`
const escape = (s: string) => s.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\n', '\\n')
/** Titolo ridotto a lettere e cifre: nell'UID niente caratteri da escapare. */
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
  ].join('\r\n')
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

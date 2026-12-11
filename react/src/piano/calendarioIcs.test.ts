import { unzlibSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { generaIcs, urlCalendarioBackend, type EventoCalendario } from './calendarioIcs'

// Stessi casi di test/utils/calendario_ics_test.dart della versione Flutter.

const ev = (titolo: string, g: number, h: number): EventoCalendario => ({ titolo, inizio: new Date(2026, 6, g, h, 30), fine: new Date(2026, 6, g, h + 5, 0) })

describe('generaIcs', () => {
  it('più eventi in un VCALENDAR, UID fisso, escape del titolo', () => {
    const adesso = new Date(Date.UTC(2026, 9, 22, 8, 0, 0))
    const testo = generaIcs([ev('CVS (sera)', 1, 18), ev('CVS (notte)', 2, 23)], adesso)
    expect(testo.endsWith('END:VCALENDAR\r\n')).toBe(true)
    const righe = testo.split('\r\n').slice(0, -1)
    expect(righe[0]).toBe('BEGIN:VCALENDAR')
    expect(righe.at(-1)).toBe('END:VCALENDAR')
    expect(righe.filter((r) => r === 'BEGIN:VEVENT')).toHaveLength(2)
    expect(righe.filter((r) => r === 'DTSTAMP:20261022T080000Z')).toHaveLength(2)
    expect(righe).toContain('UID:20260701T183000-cvs-sera-@ambuturni')
    expect(righe).toContain('DTSTART:20260701T183000')
    expect(generaIcs([ev('a;b,c\\d', 1, 8)])).toContain('SUMMARY:a\\;b\\,c\\\\d')
    expect(generaIcs([]).split('\r\n')).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AmbuTurni//IT', 'END:VCALENDAR', ''])
  })
  it('un a capo nel titolo non aggiunge righe; righe lunghe piegate a 75 ottetti senza spezzare gli accenti', () => {
    const testo = generaIcs([ev('CVS\r\nX-FINTO:1\rY', 1, 8)])
    expect(testo).toContain('SUMMARY:CVS\\nX-FINTO:1\\nY')
    expect(testo.split('\r\n').some((r) => r.startsWith('X-FINTO'))).toBe(false)
    const lungo = `CVS (assistenza: ${'è'.repeat(60)})`
    const righe = generaIcs([ev(lungo, 1, 8)]).split('\r\n')
    const codifica = new TextEncoder()
    expect(righe.every((r) => codifica.encode(r).length <= 75)).toBe(true)
    // Ricucendo le righe piegate torna il titolo intero.
    expect(righe.join('\r\n').replaceAll('\r\n ', '')).toContain(`SUMMARY:${lungo}`)
  })
})

describe('urlCalendarioBackend', () => {
  const mesePieno = generaIcs(Array.from({ length: 62 }, (_, i) => ev(`CVS (turno ${i % 3})`, (i % 31) + 1, 6 + (i % 12))))
  const decodifica = (d: string) => {
    const b64 = d.replaceAll('-', '+').replaceAll('_', '/')
    const byte = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0))
    return new TextDecoder().decode(unzlibSync(byte))
  }
  it('GET col file compresso che torna identico, sotto il limite di nginx', () => {
    const url = new URL(urlCalendarioBackend('https://esempio.it/', mesePieno, 'cvs_turni_2026_10.ics'))
    expect(url.origin).toBe('https://esempio.it')
    expect(url.pathname).toBe('/api/calendario.ics')
    expect(url.searchParams.get('nome')).toBe('cvs_turni_2026_10.ics')
    expect(url.searchParams.has('scarica')).toBe(false)
    const d = url.searchParams.get('d') ?? ''
    expect(d).not.toContain('=')
    expect(decodifica(d)).toBe(mesePieno)
    expect(new TextEncoder().encode(mesePieno).length).toBeGreaterThan(8192)
    expect(url.toString().length).toBeLessThan(4096)
    expect(new URL(urlCalendarioBackend('https://esempio.it', 'x', 'a.ics', true)).searchParams.get('scarica')).toBe('1')
  })
})

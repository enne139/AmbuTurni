import { describe, expect, it } from 'vitest'
import { leggiBackup, timestampFile } from './formato'

describe('leggiBackup', () => {
  it('rifiuta JSON malformato e versioni non valide', () => {
    expect(leggiBackup('{')).toEqual({ ok: false, messaggio: 'File non valido (JSON malformato).' })
    expect(leggiBackup('[]')).toMatchObject({ ok: false })
    expect(leggiBackup('{"version": "2"}')).toEqual({
      ok: false,
      messaggio: 'File non valido: il campo "version" non è un numero.',
    })
    expect(leggiBackup('{}')).toEqual({ ok: false, messaggio: 'Formato backup non supportato (versione 0).' })
    expect(leggiBackup('{"version": 1, "tables": []}')).toEqual({
      ok: false,
      messaggio: 'File non valido: il campo "tables" non è un oggetto.',
    })
  })

  it('legge le tabelle sotto "tables" dei backup della vecchia app React Native', () => {
    const letto = leggiBackup(
      JSON.stringify({
        version: 1,
        tables: {
          turni: [
            {
              id: 't1',
              data: '2025-03-04T00:00:00.000Z',
              tipologia_id: 'a',
              tipologie_extra: '["b","c"]',
              descrizione: '08:00 - 14:00',
            },
          ],
        },
      }),
    )
    expect(letto.ok).toBe(true)
    if (!letto.ok) return
    expect(letto.tabelle.turni).toEqual([
      { id: 't1', data: '2025-03-04', tipologie: '["a","b","c"]', orario: '08:00 - 14:00' },
    ])
    expect(letto.preferenze).toBeNull()
  })

  it('tiene orario se il backup ha già la colonna nuova', () => {
    const letto = leggiBackup(
      JSON.stringify({ version: 2, assistenze: [{ id: 'a1', descrizione: 'vecchia', orario: '12:00' }] }),
    )
    expect(letto.ok && letto.tabelle.assistenze).toEqual([{ id: 'a1', orario: '12:00' }])
  })

  it('ignora tipologie_extra rovinate senza perdere la primaria', () => {
    const letto = leggiBackup(
      JSON.stringify({ version: 1, turni: [{ id: 't', data: '2025-01-01', tipologia_id: 'x', tipologie_extra: '[' }] }),
    )
    expect(letto.ok && letto.tabelle.turni?.[0]?.tipologie).toBe('["x"]')
  })

  it('segnala le tabelle che non sono elenchi', () => {
    const letto = leggiBackup(JSON.stringify({ version: 2, persone: 'niente', ospedali: [] }))
    expect(letto.ok && letto.tabelleNonValide).toEqual(['persone'])
    expect(letto.ok && letto.tabelle.ospedali).toEqual([])
  })
})

describe('timestampFile', () => {
  it('scrive AAAAMMGG_HH_MM', () => {
    expect(timestampFile(new Date(2026, 0, 5, 7, 3))).toBe('20260105_07_03')
  })
})

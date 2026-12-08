import { describe, expect, it } from 'vitest'
import { dataComunicato, dataDaNomeFile, dimensioneLeggibile, filtraComunicati, raggruppaPerMese, tagsDi, tuttiTag } from './comunicati'

// Stessi casi di test/utils/comunicati_test.dart della versione Flutter.

describe('dataDaNomeFile', () => {
  it('legge AAAAMMGG e scarta le date impossibili', () => {
    expect(dataDaNomeFile('20260115_003_verbale-assemblea.pdf')).toEqual(new Date(2026, 0, 15))
    expect(dataDaNomeFile('20261231')).toEqual(new Date(2026, 11, 31))
    expect(dataDaNomeFile('2026011')).toBeNull()
    expect(dataDaNomeFile(null)).toBeNull()
    expect(dataDaNomeFile('verbale_2026.pdf')).toBeNull()
    expect(dataDaNomeFile('20261301_x.pdf')).toBeNull()
    expect(dataDaNomeFile('20260431_x.pdf')).toBeNull()
    expect(dataDaNomeFile('20240229_x.pdf')).toEqual(new Date(2024, 1, 29))
    expect(dataDaNomeFile('20260229_x.pdf')).toBeNull()
  })
})

describe('dataComunicato', () => {
  it('nome file, poi createdAt, poi una data fissa', () => {
    expect(dataComunicato({ fileName: '20250301_001_x.pdf', createdAt: '2026-09-02T10:00:00Z' })).toEqual(new Date(2025, 2, 1))
    expect(dataComunicato({ fileName: 'verbale.pdf', createdAt: '2026-09-02T10:00:00Z' })).toEqual(new Date('2026-09-02T10:00:00Z'))
    expect(dataComunicato({ fileName: 'verbale.pdf', createdAt: null })).toEqual(new Date(1970, 0, 1))
  })
})

describe('raggruppaPerMese', () => {
  it('intestazioni dal più recente, data decrescente nel mese, nessuno perso', () => {
    const gruppi = raggruppaPerMese([
      { id: 'a', fileName: '20260115_001_x.pdf' },
      { id: 'b', fileName: '20260810_002_x.pdf' },
      { id: 'c', fileName: '20251220_003_x.pdf' },
      { id: 'd', fileName: '20260120_004_x.pdf' },
      { id: 'e', fileName: 'verbale.pdf', createdAt: null },
    ])
    expect([...gruppi.keys()]).toEqual(['Agosto 2026', 'Gennaio 2026', 'Dicembre 2025', 'Gennaio 1970'])
    expect(gruppi.get('Gennaio 2026')?.map((c) => c.id)).toEqual(['d', 'a'])
  })
})

describe('tag', () => {
  it('tagsDi tollera valori strani, tuttiTag li ordina', () => {
    expect(tagsDi({ tags: ['formazione', 42, null] })).toEqual(['formazione'])
    expect(tagsDi({ tags: 'formazione' })).toEqual([])
    expect(tagsDi({})).toEqual([])
    expect(tuttiTag([{ tags: ['sicurezza', 'formazione'] }, { tags: ['formazione', 'assemblea'] }, { tags: [] }])).toEqual([
      'assemblea',
      'formazione',
      'sicurezza',
    ])
  })
})

describe('filtraComunicati', () => {
  const lista = [
    { id: 'a', fileName: '20260115_001_verbale-assemblea.pdf', titolo: null, tags: ['assemblea'] },
    { id: 'b', fileName: '20260210_002_corso-blsd.pdf', titolo: 'Corso BLSD', tags: ['formazione', 'sicurezza'] },
    { id: 'c', fileName: '20260305_003_avviso.pdf', titolo: null, tags: [] },
  ]
  it('ricerca su nome e titolo, tag in OR, i due in AND', () => {
    expect(filtraComunicati(lista)).toHaveLength(3)
    expect(filtraComunicati(lista, 'BLSD').map((c) => c.id)).toEqual(['b'])
    expect(filtraComunicati(lista, 'corso').map((c) => c.id)).toEqual(['b'])
    expect(filtraComunicati(lista, '', new Set(['assemblea', 'sicurezza'])).map((c) => c.id)).toEqual(['a', 'b'])
    expect(filtraComunicati(lista, '', new Set(['formazione'])).map((c) => c.id)).toEqual(['b'])
    expect(filtraComunicati(lista, 'blsd', new Set(['assemblea']))).toEqual([])
  })
})

it('dimensioneLeggibile', () => {
  expect(dimensioneLeggibile(0)).toBe('—')
  expect(dimensioneLeggibile(512)).toBe('512 B')
  expect(dimensioneLeggibile(1536)).toBe('1.5 KB')
})

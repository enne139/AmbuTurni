import { describe, expect, it } from 'vitest'
import { getOspedali } from '../dati/helpers'
import { dbInMemoria } from '../test/dbMemoria'
import { esportaOspedali, importaOspedali } from './ospedali'

describe('ospedali', () => {
  it('import da elenco o da backup, per nome, senza cancellare niente', async () => {
    const db = dbInMemoria()
    expect(await importaOspedali(db, '{rotto')).toBe('File non valido (JSON malformato).')
    expect(await importaOspedali(db, '{"version": 2}')).toBe('File non valido: non contiene un elenco di ospedali.')
    expect(await importaOspedali(db, JSON.stringify([{ nome: 'Molinette', citta: 'Torino' }, { citta: 'senza nome' }]))).toBe(
      'Import completato: 1 nuovi, 0 aggiornati. (1 righe scartate: nome mancante o formato non valido)',
    )
    expect(await importaOspedali(db, JSON.stringify({ ospedali: [{ nome: 'Molinette', via: 'Corso Bramante 88' }, { nome: 'CTO' }] }))).toBe(
      'Import completato: 1 nuovi, 1 aggiornati.',
    )
    const molinette = (await getOspedali(db)).find((o) => o.nome === 'Molinette')
    expect([molinette?.citta, molinette?.via]).toEqual(['Torino', 'Corso Bramante 88'])
  })
  it("l'esportazione si reimporta uguale", async () => {
    const db = dbInMemoria()
    await importaOspedali(db, JSON.stringify([{ nome: 'CTO', citta: 'Torino', lat: 45.03, lng: 7.66, regione: 'Piemonte' }]))
    const { contenuto, nome } = await esportaOspedali(db)
    expect(nome).toMatch(/^ambuturni_ospedali_\d{8}_\d{2}_\d{2}\.json$/)
    const altro = dbInMemoria()
    await importaOspedali(altro, contenuto)
    expect(await getOspedali(altro)).toMatchObject([{ nome: 'CTO', citta: 'Torino', lat: 45.03, lng: 7.66, regione: 'Piemonte' }])
  })
})

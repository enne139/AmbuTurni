import { describe, expect, it } from 'vitest'
import { dbInMemoria } from '../test/dbMemoria'
import { TIPO } from './campi'
import {
  contaOccorrenzePersone,
  contaValoriNonPiuValidi,
  deleteCampoServizio,
  deleteServizio,
  deleteTurno,
  getCampiServizio,
  getServizi,
  getTurni,
  saveAssociazione,
  saveCampoServizio,
  savePersona,
  saveServizio,
  saveTurno,
  upsertOspedali,
  getOspedali,
} from './helpers'
import { turnoVuoto, type Servizio } from './modelli'

const servizio = (id: string, turnoId: string, campi: Record<string, unknown> = {}): Servizio => ({
  id,
  turno_id: turnoId,
  codice_chiamata: null,
  codice_uscita: null,
  ospedale_id: null,
  descrizione: null,
  ordine: 0,
  campi,
})

describe('turni', () => {
  it('numera per associazione in ordine di data e rinumera quando si sposta o si elimina', async () => {
    const db = dbInMemoria()
    const cv = await saveAssociazione(db, 'Croce Verde', null)
    const pa = await saveAssociazione(db, 'Pubblica', null)
    await saveTurno(db, { ...turnoVuoto('t2', '2026-11-20'), associazione_id: cv })
    await saveTurno(db, { ...turnoVuoto('t1', '2026-11-02'), associazione_id: cv })
    await saveTurno(db, { ...turnoVuoto('t3', '2026-12-01'), associazione_id: cv })
    const numeri = async () => Object.fromEntries((await getTurni(db)).map((t) => [t.id, t.numero_progressivo]))
    expect(await numeri()).toEqual({ t1: 1, t2: 2, t3: 3 })

    // t2 passa all'altra associazione: tutte e due si rinumerano.
    const t2 = (await getTurni(db)).find((t) => t.id === 't2')!
    await saveTurno(db, { ...t2, associazione_id: pa })
    expect(await numeri()).toEqual({ t1: 1, t2: 1, t3: 2 })

    await deleteTurno(db, 't1')
    expect(await numeri()).toEqual({ t2: 1, t3: 1 })
  })

  it('tiene il contatore dei servizi e non lo azzera modificando il turno', async () => {
    const db = dbInMemoria()
    await saveTurno(db, turnoVuoto('t', '2026-01-01'))
    await saveServizio(db, servizio('s1', 't'))
    await saveServizio(db, servizio('s2', 't'))
    const [t] = await getTurni(db)
    expect(t.num_servizi).toBe(2)
    await saveTurno(db, { ...t, note: 'modificato', num_servizi: 0 })
    expect((await getTurni(db))[0].num_servizi).toBe(2)
    await deleteServizio(db, 's1', 't')
    expect((await getTurni(db))[0].num_servizi).toBe(1)
  })

  it('cerca anche nella descrizione dei servizi senza duplicare i turni', async () => {
    const db = dbInMemoria()
    await saveTurno(db, turnoVuoto('t', '2026-01-01'))
    await saveServizio(db, { ...servizio('s1', 't'), descrizione: 'dolore 100% toracico' })
    await saveServizio(db, { ...servizio('s2', 't'), descrizione: 'dolore' })
    expect((await getTurni(db, { ricerca: 'dolore' })).length).toBe(1)
    expect((await getTurni(db, { ricerca: '100%' })).length).toBe(1)
    expect((await getTurni(db, { ricerca: '10_' })).length).toBe(0)
  })
})

describe('campi personalizzati', () => {
  it('converte i valori quando cambia il tipo e li toglie quando si elimina il campo', async () => {
    const db = dbInMemoria()
    const opzioni = [
      { id: 'a', nome: 'Alfa' },
      { id: 'b', nome: 'Beta' },
    ]
    const campo = { id: 'pat', nome: 'Patologie', tipo: TIPO.combo, opzioni, visibile: true, ordine: 0 }
    await saveCampoServizio(db, campo)
    expect((await getCampiServizio(db)).map((c) => c.id)).toEqual(['sesso_eta', 'pat'])

    await saveTurno(db, turnoVuoto('t', '2026-01-01'))
    await saveServizio(db, servizio('s1', 't', { pat: ['a', 'b'] }))
    await saveServizio(db, servizio('s2', 't', { pat: ['b'] }))

    const tendina = { ...campo, tipo: TIPO.tendina }
    // s1 perde un valore (ne resta uno), s2 no.
    expect(await contaValoriNonPiuValidi(db, tendina)).toBe(1)
    await saveCampoServizio(db, tendina)
    expect((await getServizi(db, 't')).map((s) => s.campi)).toEqual([{ pat: 'a' }, { pat: 'b' }])

    await deleteCampoServizio(db, 'pat')
    expect((await getServizi(db, 't')).map((s) => s.campi)).toEqual([{}, {}])
    await expect(deleteCampoServizio(db, 'sesso_eta')).rejects.toThrow('non si elimina')
  })
})

describe('anagrafiche', () => {
  it('conta una persona una volta per turno anche con due ruoli', async () => {
    const db = dbInMemoria()
    const p = await savePersona(db, 'Rossi', 'Anna')
    await saveTurno(db, { ...turnoVuoto('t1', '2026-01-01'), eq1_autista_id: p, eq2_autista_id: p })
    await saveTurno(db, { ...turnoVuoto('t2', '2026-01-02'), eq1_cs_id: p })
    expect((await contaOccorrenzePersone(db)).get(p)).toBe(2)
  })

  it('upsert degli ospedali per nome senza cancellare l’indirizzo', async () => {
    const db = dbInMemoria()
    await upsertOspedali(db, [{ nome: 'San Paolo', via: 'Via Roma 1', citta: 'Savona' }])
    const esito = await upsertOspedali(db, [{ nome: 'San Paolo', lat: 44.3, lng: 8.4, regione: 'Liguria' }, { nome: '' }, 'x', { nome: 'Nuovo' }])
    expect(esito).toEqual({ creati: 1, aggiornati: 1, scartati: 2 })
    const [nuovo, sp] = await getOspedali(db)
    expect(nuovo.nome).toBe('Nuovo')
    expect(sp).toMatchObject({ nome: 'San Paolo', via: 'Via Roma 1', citta: 'Savona', lat: 44.3, regione: 'Liguria' })
  })
})

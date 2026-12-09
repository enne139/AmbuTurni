import { afterEach, describe, expect, it, vi } from 'vitest'
import { dbInMemoria } from '../test/dbMemoria'
import { esportaBackup, importaBackup, preferenzeLocali, type PreferenzeBackup } from './backup'

/** Preferenze finte: il test non ha localStorage. */
function preferenzeFinte(iniziali: Record<string, unknown> = {}) {
  const salvate: Record<string, unknown> = { ...iniziali }
  const pref: PreferenzeBackup = {
    leggi: () => ({ ...salvate }),
    ripristina: (p) => Object.assign(salvate, p),
  }
  return { pref, salvate }
}

const backupDiProva = {
  version: 2,
  exportedAt: '2026-12-01T10:00:00.000Z',
  associazioni: [{ id: 'cv', nome: 'Croce Verde', colore: '#43A047' }],
  persone: [{ id: 'p1', nome: 'Anna', cognome: 'Rossi' }],
  tipologie_turno: [{ id: 'notte', nome: 'Notte', ordine: 0 }],
  turni: [
    // Numeri e contatori sbagliati apposta: l'import li ricalcola.
    { id: 't2', associazione_id: 'cv', numero_progressivo: 9, data: '2026-11-20', ore: 6, num_servizi: 7, created_at: '2026-11-20 10:00:00' },
    { id: 't1', associazione_id: 'cv', numero_progressivo: 9, data: '2026-11-02', ore: 8.5, tipologie: '["notte"]', eq1_autista_id: 'p1', created_at: '2026-11-02 10:00:00' },
  ],
  servizi: [
    { id: 's1', turno_id: 't1', codice_chiamata: 'ROSSO', ordine: 0, campi: '{"sesso_eta":{"sesso":"f","eta":80}}' },
    // Codice fuori dal CHECK: la riga va scartata e contata.
    { id: 's2', turno_id: 't1', codice_chiamata: 'BLU', ordine: 1 },
    // Colonna che non esiste: scartata anche questa.
    { id: 's3', turno_id: 't1', colonna_inventata: 1 },
  ],
  preferenze: { piano_turni_url: 'https://esempio', backend_sync_fogli_attivo: false, piano_turni_ultima_ricerca: '' },
}

describe('importaBackup', () => {
  it('ripristina i dati, scarta le righe non valide e ricalcola numeri e contatori', async () => {
    const db = dbInMemoria()
    const { pref, salvate } = preferenzeFinte()
    const esito = await importaBackup(db, JSON.stringify(backupDiProva), pref)

    expect(esito).toBe(
      'Import completato. Dati del 2026-12-01T10:00:00.000Z ripristinati. Attenzione: 2 righe non valide scartate (dettagli nella console).',
    )
    const turni = await db.query('SELECT id, numero_progressivo, num_servizi FROM turni ORDER BY data')
    expect(turni).toEqual([
      { id: 't1', numero_progressivo: 1, num_servizi: 1 },
      { id: 't2', numero_progressivo: 2, num_servizi: 0 },
    ])
    expect(salvate).toMatchObject({ piano_turni_url: 'https://esempio' })
  })

  it('tiene i campi dei servizi se il backup non li contiene', async () => {
    const db = dbInMemoria()
    await importaBackup(db, JSON.stringify({ version: 1, persone: [] }), preferenzeFinte().pref)
    const campi = await db.query<{ id: string }>('SELECT id FROM campi_servizio')
    expect(campi.map((c) => c.id)).toEqual(['sesso_eta'])
  })

  it('sostituisce i dati che c’erano prima', async () => {
    const db = dbInMemoria()
    await importaBackup(db, JSON.stringify(backupDiProva), preferenzeFinte().pref)
    await importaBackup(db, JSON.stringify({ version: 2, persone: [{ id: 'p9', nome: 'Luca', cognome: 'Bianchi' }] }), preferenzeFinte().pref)
    expect(await db.query('SELECT id FROM persone')).toEqual([{ id: 'p9' }])
    expect(await db.query('SELECT id FROM turni')).toEqual([])
  })

  it('sostituisce le tessere se il backup le contiene, le tiene se non le contiene', async () => {
    const db = dbInMemoria()
    const tessera = (nome: string) => ({ id: 'k1', nome, valore: '123', tipo: 'qr' })
    await importaBackup(db, JSON.stringify({ version: 2, tessere: [tessera('Vecchia'), { ...tessera('Tolta'), id: 'k2' }] }), preferenzeFinte().pref)
    // Stesso id già presente: prima la riga del backup veniva scartata.
    const esito = await importaBackup(db, JSON.stringify({ version: 2, tessere: [tessera('Nuova')] }), preferenzeFinte().pref)
    expect(esito).not.toContain('scartate')
    expect(await db.query('SELECT id, nome FROM tessere')).toEqual([{ id: 'k1', nome: 'Nuova' }])
    await importaBackup(db, JSON.stringify({ version: 2, persone: [] }), preferenzeFinte().pref)
    expect(await db.query('SELECT id FROM tessere')).toEqual([{ id: 'k1' }])
  })

  it('restituisce il messaggio di errore per un file non valido', async () => {
    expect(await importaBackup(dbInMemoria(), 'non json', preferenzeFinte().pref)).toBe('File non valido (JSON malformato).')
  })
})

describe('esportaBackup', () => {
  it('esporta un file che si reimporta uguale', async () => {
    const db = dbInMemoria()
    const { pref } = preferenzeFinte({ modalita_chiara: true })
    await importaBackup(db, JSON.stringify(backupDiProva), pref)
    const esportato = JSON.parse(await esportaBackup(db, pref)) as Record<string, unknown>

    expect(esportato.version).toBe(2)
    expect(esportato.preferenze).toMatchObject({ modalita_chiara: true })
    expect((esportato.turni as unknown[]).length).toBe(2)
    // Il backup di prova non ha campi: restano quelli iniziali, ed escono.
    expect((esportato.campi_servizio as { id: string }[]).map((c) => c.id)).toEqual(['sesso_eta'])

    const altro = dbInMemoria()
    await importaBackup(altro, JSON.stringify(esportato), preferenzeFinte().pref)
    expect(await altro.query('SELECT * FROM servizi')).toEqual(await db.query('SELECT * FROM servizi'))
  })
})

describe('preferenzeLocali', () => {
  afterEach(() => vi.unstubAllGlobals())

  /** localStorage finto, basta per le preferenze. */
  function stubLocalStorage(iniziale: Record<string, string> = {}) {
    const dati = new Map(Object.entries(iniziale))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => dati.get(k) ?? null,
      setItem: (k: string, v: string) => void dati.set(k, v),
      removeItem: (k: string) => void dati.delete(k),
    })
    return dati
  }

  it('ripristina come la versione Flutter: niente stringhe vuote, false e liste vuote sì', () => {
    const dati = stubLocalStorage({ 'flutter.piano_turni_ultima_ricerca': '"Rossi"' })
    preferenzeLocali.ripristina({
      piano_turni_url: 'https://esempio',
      piano_turni_ultima_ricerca: '',
      backend_sync_fogli_attivo: false,
      tools_attivi: [],
      piano_turni_fogli: { '2026-11': 'https://foglio' },
      modalita_chiara: 'sì',
    })
    expect(Object.fromEntries(dati)).toEqual({
      'flutter.piano_turni_url': '"https://esempio"',
      'flutter.piano_turni_ultima_ricerca': '"Rossi"',
      'flutter.backend_sync_fogli_attivo': 'false',
      'flutter.tools_attivi': '[]',
      // In shared_preferences l'archivio dei fogli è una stringa JSON.
      'flutter.piano_turni_fogli': JSON.stringify(JSON.stringify({ '2026-11': 'https://foglio' })),
    })
  })

  it("legge l'archivio dei fogli come oggetto e null per ciò che manca", () => {
    stubLocalStorage({ 'flutter.piano_turni_fogli': JSON.stringify('{"2026-12":"u"}') })
    const p = preferenzeLocali.leggi()
    expect(p.piano_turni_fogli).toEqual({ '2026-12': 'u' })
    expect(p.modalita_chiara).toBeNull()
  })
})

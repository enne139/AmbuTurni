import { describe, expect, it } from 'vitest'
import { TIPO, type CampoServizio } from '../dati/campi'
import { campiDaJson, campiInJson, FORMATO_CAMPI, unisciCampi } from './campiCondivisi'

// Stessi casi di test/utils/campi_condivisi_test.dart della versione Flutter.

const c = (x: Partial<CampoServizio> & Pick<CampoServizio, 'id' | 'nome' | 'tipo'>): CampoServizio => ({
  opzioni: [],
  visibile: true,
  ordine: 0,
  ...x,
})
const speciale = c({ id: 'sesso_eta', nome: 'Sesso ed età', tipo: TIPO.sessoEta, opzioni: [{ id: 'm', nome: 'M' }, { id: 'f', nome: 'F' }, { id: 'a', nome: 'A' }] })
const colore = c({
  id: 'colore_invio',
  nome: 'Colore invio',
  tipo: TIPO.colori,
  ordine: 1,
  opzioni: [{ id: 'verde', nome: 'Verde', colore: '#43A047' }, { id: 'giallo', nome: 'Giallo', colore: '#FDD835' }],
})

describe('file della lista dei campi', () => {
  it("esporta e rilegge la stessa lista, nell'ordine", () => {
    const json = campiInJson([colore, speciale], new Date(Date.UTC(2026, 10, 12)))
    expect(JSON.parse(json).formato).toBe(FORMATO_CAMPI)
    const letti = campiDaJson(json)
    expect(letti.scartati).toBe(0)
    expect(letti.campi.map((x) => x.id)).toEqual(['sesso_eta', 'colore_invio'])
    expect(letti.campi[1].opzioni[0].colore).toBe('#43A047')
  })

  it('legge anche un backup completo (tabella campi_servizio)', () => {
    const backup = JSON.stringify({ version: 2, campi_servizio: [{ id: 'x', nome: 'Peso', tipo: 'NUMERO', opzioni: '[]', visibile: 0, ordine: 0 }] })
    const [campo] = campiDaJson(backup).campi
    expect(campo.nome).toBe('Peso')
    expect(campo.visibile).toBe(false)
  })

  it('voci rovinate scartate, file sbagliati rifiutati', () => {
    const letti = campiDaJson(
      JSON.stringify({ formato: FORMATO_CAMPI, campi: [{ nome: 'Senza tipo' }, { nome: 'Tipo strano', tipo: 'BOH' }, { nome: 'Note', tipo: 'TESTO' }, 'non una mappa'] }),
    )
    expect(letti.scartati).toBe(3)
    expect(letti.campi[0].id).not.toBe('')
    expect(() => campiDaJson('{rotto')).toThrow()
    expect(() => campiDaJson(JSON.stringify({ ospedali: [] }))).toThrow()
    expect(() => campiDaJson(JSON.stringify({ formato: 'altro', campi: [] }))).toThrow()
  })
})

describe('unisciCampi', () => {
  it('aggiorna i campi uguali, aggiunge i nuovi, tiene quelli solo locali', () => {
    const mio = c({ id: 'mio', nome: 'Cosa', tipo: TIPO.testo, ordine: 2 })
    const esito = unisciCampi([speciale, colore, mio], [
      c({ id: 'altro-id', nome: 'colore INVIO', tipo: TIPO.colori, opzioni: [{ id: 'v2', nome: 'verde', colore: '#00FF00' }, { id: 'r2', nome: 'Rosso', colore: '#FF0000' }] }),
      c({ id: 'nuovo', nome: 'Peso', tipo: TIPO.numero, visibile: false }),
    ])
    expect(esito.aggiornati).toBe(1)
    expect(esito.nuovi).toBe(1)
    expect(esito.saltati).toEqual([])
    expect(esito.campi.map((x) => x.id)).toEqual(['colore_invio', 'nuovo', 'sesso_eta', 'mio'])
    expect(esito.campi.map((x) => x.ordine)).toEqual([0, 1, 2, 3])
    expect(esito.campi[0].nome).toBe('colore INVIO')
    expect(esito.campi[0].opzioni.map((o) => `${o.id}:${o.nome}:${o.colore}`)).toEqual([
      'verde:verde:#00FF00',
      'r2:Rosso:#FF0000',
      'giallo:Giallo:#FDD835',
    ])
    expect(esito.campi[1].visibile).toBe(false)
  })

  it('tipo incompatibile: il campo del file si salta, quello locale resta', () => {
    const esito = unisciCampi([c({ id: 'e', nome: 'Note', tipo: TIPO.testo })], [c({ id: 'x', nome: 'note', tipo: TIPO.numero })])
    expect(esito.saltati).toEqual(['note'])
    expect(esito.campi[0].tipo).toBe(TIPO.testo)
    expect(esito.aggiornati + esito.nuovi).toBe(0)
  })

  it('da tendina a colori si può, e i valori senza colore ne ricevono uno', () => {
    const esito = unisciCampi(
      [c({ id: 'p', nome: 'Priorità', tipo: TIPO.tendina, opzioni: [{ id: 'alta', nome: 'Alta' }] })],
      [c({ id: 'p', nome: 'Priorità', tipo: TIPO.colori, opzioni: [{ id: 'bassa', nome: 'Bassa', colore: '#43A047' }] })],
      ['#43A047', '#E53935'],
    )
    const [campo] = esito.campi
    expect(campo.tipo).toBe(TIPO.colori)
    expect(campo.opzioni.map((o) => o.id)).toEqual(['bassa', 'alta'])
    expect(campo.opzioni[1].colore).toBe('#E53935')
  })

  it("la combo box si unisce solo con un'altra combo box", () => {
    const combo = c({ id: 't', nome: 'Destinazione', tipo: TIPO.combo, opzioni: [{ id: 'ps', nome: 'Pronto soccorso' }] })
    const esito = unisciCampi([combo], [c({ id: 'altro', nome: 'Destinazione', tipo: TIPO.combo, opzioni: [{ id: 'x', nome: 'Reparto' }] })])
    expect(esito.saltati).toEqual([])
    expect(esito.campi[0].id).toBe('t')
    expect(esito.campi[0].opzioni.map((o) => o.nome)).toEqual(['Reparto', 'Pronto soccorso'])
    const conRicerca = unisciCampi([combo], [c({ id: 't', nome: 'Destinazione', tipo: TIPO.comboRicerca })])
    expect(conRicerca.saltati).toEqual([])
    expect(conRicerca.campi[0].tipo).toBe(TIPO.comboRicerca)
    expect(unisciCampi([c({ id: 'n', nome: 'Note', tipo: TIPO.testo })], [c({ id: 'n', nome: 'Note', tipo: TIPO.combo })]).saltati).toEqual(['Note'])
    expect(unisciCampi([c({ id: 'd', nome: 'Arrivo', tipo: TIPO.tendina })], [c({ id: 'd', nome: 'Arrivo', tipo: TIPO.combo })]).saltati).toEqual(['Arrivo'])
  })

  it('il campo speciale si riconosce dal tipo e tiene il suo nome', () => {
    const esito = unisciCampi([speciale], [
      c({ id: 'diverso', nome: 'Paziente', tipo: TIPO.sessoEta, visibile: false, opzioni: [{ id: 'x', nome: 'F' }, { id: 'y', nome: 'Non indicato' }] }),
    ])
    const [campo] = esito.campi
    expect(campo.id).toBe('sesso_eta')
    expect(campo.nome).toBe('Sesso ed età')
    expect(campo.visibile).toBe(false)
    expect(campo.opzioni.map((o) => o.id)).toEqual(['f', 'y', 'm', 'a'])
  })

  it('un campo nuovo con un id già usato qui ne riceve uno diverso', () => {
    const locale = c({ id: 'stesso', nome: 'A', tipo: TIPO.testo })
    expect(unisciCampi([locale], [c({ id: 'stesso', nome: 'B', tipo: TIPO.numero })]).saltati).toEqual(['B'])
    expect(unisciCampi([locale], [c({ id: 'altro', nome: 'C', tipo: TIPO.numero })]).campi.map((x) => x.id)).toEqual(['altro', 'stesso'])
  })
})

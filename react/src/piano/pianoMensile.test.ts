import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { buco, PianoMensile, parsePianoMensile, perRicerca, postoLibero, senzaTitolo, type SlotPiano } from './pianoMensile'
import { creaXlsx, type Celle } from './xlsxDiProva'
import { leggiXlsx } from './xlsx'

// Stessi casi di test/utils/piano_mensile_test.dart della versione Flutter.

const parsa = (fogli: Record<string, Celle>) => parsePianoMensile(creaXlsx(fogli))
const base = (celle: Celle, nome = 'LUN 1'): Record<string, Celle> => ({ [nome]: { B2: '01/07/2026', ...celle } })
const ruolo = (slots: SlotPiano[], r: SlotPiano['ruolo']) => slots.find((s) => s.ruolo === r)

describe('lettore XLSX', () => {
  it('stringhe condivise con entità, numeri, celle mancanti', () => {
    const fogli = leggiXlsx(creaXlsx({ Foglio: { A1: 'a & <b>', C1: 5.5, B3: 'x' } }))
    const f = fogli.get('Foglio')
    expect(f?.[0]).toEqual(['a & <b>', null, 5.5])
    expect(f?.[1]).toEqual([])
    expect(f?.[2][1]).toBe('x')
  })
  it('rifiuta un file che non è uno zip', () => {
    expect(() => leggiXlsx(new Uint8Array([1, 2, 3]))).toThrow('non è un XLSX valido')
  })

  // XLSX scritto a mano: virgolette singole, Target con "..", entità
  // impossibili, <v> vuoto, una seconda scheda da non leggere.
  const aMano = (foglio: string, extra: Record<string, Uint8Array> = {}) =>
    zipSync({
      'xl/workbook.xml': strToU8(`<workbook><sheets><sheet name='LUN 1' sheetId='1' r:id='rId1'/><sheet name="Note" sheetId="2" r:id="rId2"/></sheets></workbook>`),
      'xl/_rels/workbook.xml.rels': strToU8(
        `<Relationships><Relationship Id='rId1' Target='worksheets/../worksheets/sheet1.xml'/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
      ),
      'xl/worksheets/sheet1.xml': strToU8(foglio),
      'xl/worksheets/sheet2.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="str"><v>nota</v></c></row></sheetData></worksheet>'),
      ...extra,
    })
  it('virgolette singole, percorsi con .., entità impossibili e <v> vuoto', () => {
    const fogli = leggiXlsx(
      aMano(
        `<worksheet><sheetData><row r='1'><c r='A1' t='str'><v>a&#x110000;b&#99999999999;c&#233;</v></c><c r="B1"><v></v></c><c r="C1"><v>7</v></c></row></sheetData></worksheet>`,
      ),
    )
    expect(fogli.get('LUN 1')?.[0]).toEqual(['a&#x110000;b&#99999999999;cé', null, 7])
    expect(fogli.get('Note')?.[0]).toEqual(['nota'])
  })
  it('con il filtro legge solo le schede scelte', () => {
    const fogli = leggiXlsx(aMano('<worksheet><sheetData/></worksheet>'), (n) => n !== 'Note')
    expect([...fogli.keys()]).toEqual(['LUN 1'])
  })
  // Salvato senza compressione (level 0): comprimere 51 MB è lento, e al
  // lettore basta la dimensione dichiarata nello zip.
  it('rifiuta un file interno troppo grande (zip bomb)', { timeout: 30_000 }, () => {
    const enorme = zipSync({
      'xl/workbook.xml': strToU8(`<workbook><sheets><sheet name="LUN 1" r:id="rId1"/></sheets></workbook>`),
      'xl/_rels/workbook.xml.rels': strToU8(`<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`),
      'xl/worksheets/sheet1.xml': [new Uint8Array(51 * 1024 * 1024), { level: 0 }],
    })
    expect(() => leggiXlsx(enorme)).toThrow('troppo grande')
  })
})

describe('data e struttura del file', () => {
  it('mese e anno da B2 come testo o come data', () => {
    const p = parsa(base({}))
    expect([p.anno, p.mese, p.giorniNelMese]).toEqual([2026, 7, 31])
    // 46054 = 1 febbraio 2026 come seriale Excel.
    const q = parsa({ 'MAR 2': { B2: 46054 } })
    expect([q.anno, q.mese, q.giorniNelMese]).toEqual([2026, 2, 28])
  })
  it('senza schede giorno si rifiuta; il giorno si legge anche con DIURNO', () => {
    expect(() => parsa({ Sheet1: { A1: 'x' } })).toThrow('Nessuna scheda giorno')
    expect(parsa(base({ A6: 'H24', C6: 'Rossi' }, 'GIO DIURNO 5')).delGiorno(5)).not.toHaveLength(0)
  })
  it('B2 illeggibile: mese corrente, ma segnato come incerto', () => {
    const p = parsePianoMensile(creaXlsx({ 'LUN 1': { B2: 'boh', A6: 'H24', C6: 'Rossi' } }), new Date(2026, 3, 15))
    expect([p.anno, p.mese, p.meseIncerto]).toEqual([2026, 4, true])
    expect(parsa(base({})).meseIncerto).toBe(false)
    expect(PianoMensile.fromMap(p.toMap()).meseIncerto).toBe(false)
  })
  it('un giorno oltre la fine del mese si scarta', () => {
    expect(parsa({ 'MAR 31': { B2: '01/06/2026', A6: 'H24', C6: 'Rossi' } }).delGiorno(31)).toHaveLength(0)
  })
})

describe('blocchi equipaggio', () => {
  it('4 ruoli, titolare e sostituti separati, righe vuote come buchi', () => {
    const slots = parsa(base({ A6: 'H24', A7: 'MATTINA', C6: 'Rossi', D6: 'Verdi', C7: 'Bianchi' })).delGiorno(1)
    expect(slots).toHaveLength(4)
    const autista = ruolo(slots, 'autista')
    expect([autista?.titolare, autista?.sostituti, autista && buco(autista), autista?.descrizione, autista?.macro]).toEqual(['Rossi', 'Verdi', false, 'MATTINA', 'H24'])
    expect(ruolo(slots, 'cs')?.sostituti).toBe('')
    expect(slots.filter(buco).map((s) => s.ruolo)).toEqual(['terzo', 'quarto'])
  })
  it('solo il sostituto non è un buco; il turno com\'è scritto, senza default', () => {
    expect(buco(parsa(base({ A6: 'H24', D6: 'Verdi' })).delGiorno(1)[0])).toBe(false)
    // Prima valeva mattina con DIURNO e sera altrimenti: una fascia inventata.
    expect(parsa(base({ A6: 'H24' }, 'LUN DIURNO 1')).delGiorno(1)[0].descrizione).toBe('')
    expect(parsa(base({ A6: 'H24' })).delGiorno(1)[0].descrizione).toBe('')
    expect(parsa(base({ A6: 'H12', A7: 'TURNO POMERIGGIO', B7: 'CAP' })).delGiorno(1)[0].descrizione).toBe('TURNO POMERIGGIO')
  })
  it('H24 "CVB" del foglio di dicembre: descrizione e orario del foglio, non sera', () => {
    // Caso vero (MER 9, dicembre 2026): prima compariva come "H24 · Sera".
    const p = parsa({
      'MER 9': {
        B2: '01/12/2026',
        A16: 'H24', B16: 'AUT', C16: 'TOBLINI SEL', I16: 'AUTO 72',
        A17: 'CVB ', B17: 'CAP', C17: 'BRUNDU VAL',
        A18: '20:00 - 06:00', B18: 'SOC', C18: 'TANDI SIM',
        A19: 10, B19: 'ALL',
      },
    })
    const slots = p.delGiorno(9)
    expect(slots.map((s) => s.descrizione)).toEqual(['CVB', 'CVB', 'CVB', 'CVB'])
    expect(slots[0].orario).toBe('20:00 - 06:00')
    // Nessuna fascia preimpostata, nemmeno nella cache.
    expect('fascia' in p.toMap().slots[0]).toBe(false)
    expect(p.intervalloEvento(slots[0])).toEqual([new Date(2026, 11, 9, 20, 0), new Date(2026, 11, 10, 6, 0)])
  })
  it('schede diurna e notturna dello stesso giorno: blocchi distinti', () => {
    const p = parsa({ 'LUN DIURNO 1': { B2: '01/07/2026', A6: 'H24', C6: 'A' }, 'LUN 1': { A6: 'H24', C6: 'B' } })
    expect(new Set(p.delGiorno(1).map((s) => s.blocco)).size).toBe(2)
  })
})

describe('persone aggiuntive (SOC/ALL)', () => {
  it('righe compilate diventano slot aggiuntivi, mai buchi', () => {
    const p = parsa(
      base({ A6: 'ASSISTENZA', B6: 'AUT', B7: 'CAP', B8: 'SOC', B9: 'ALL', B10: 'SOC/ALL', B11: 'SOC/ALL', B12: 'SOC / ALL', A7: 'Concerto', C6: 'Rossi', C10: 'Extra1', D12: 'Extra2' }),
    )
    const aggiuntivi = p.delGiorno(1).filter((s) => s.ruolo === 'aggiuntivo')
    expect(aggiuntivi.map((s) => s.titolare + s.sostituti)).toEqual(['Extra1', '', 'Extra2'])
    expect(aggiuntivi.map(postoLibero)).toEqual([false, true, false])
    expect(p.buchiDelGiorno(1)).toHaveLength(3)
    expect(p.giorniInServizio('extra2')).toEqual(new Set([1]))
  })
  it('5ª riga SOC/ALL vuota, 6ª ALL compilata', () => {
    const p = parsa(base({ A6: 'ASSISTENZA', A7: 'Mercatino', B6: 'AUT', B7: 'CAP', B8: 'SOC/ALL', B9: 'SOC/ALL', B10: 'SOC/ALL', B11: 'ALL', C6: 'Rossi', C11: 'Pino' }))
    expect(p.delGiorno(1).filter((s) => s.ruolo === 'aggiuntivo').map((s) => s.titolare)).toEqual(['', 'Pino'])
  })
  it('un blocco senza righe in più non assorbe il blocco che segue', () => {
    const p = parsa(base({ A6: 'H24', B6: 'AUT', B7: 'CAP', B8: 'SOC', B9: 'ALL', A10: 'H12', B10: 'AUT', C10: 'Neri' }))
    const slots = p.delGiorno(1)
    expect(slots).toHaveLength(8)
    expect(slots[4].macro).toBe('H12')
    expect(slots[4].titolare).toBe('Neri')
  })
})

describe('blocchi senza titolo', () => {
  it('con i nomi si leggono, da sistemare e senza buchi; il nome conta come in servizio', () => {
    // Caso vero (GIO 10, dicembre 2026): nomi nel terzo blocco, colonna A vuota.
    const p = parsa({
      'GIO 10': { B2: '01/12/2026', B16: 'AUT', C16: 'ARRIGONI FAB', B17: 'CAP', B18: 'SOC', C18: 'TOSI MAS', A19: 0, B19: 'ALL' },
    })
    const slots = p.delGiorno(10)
    expect(slots.map((s) => [s.macro, s.ruolo, s.titolare])).toEqual([
      ['', 'autista', 'ARRIGONI FAB'],
      ['', 'cs', ''],
      ['', 'terzo', 'TOSI MAS'],
      ['', 'quarto', ''],
    ])
    expect(slots.every(senzaTitolo)).toBe(true)
    expect(p.buchiDelGiorno(10)).toHaveLength(0)
    expect(p.giorniInServizio('arrigoni')).toEqual(new Set([10]))
  })
  it('senza nomi sono spazio predisposto; AUT in colonna B serve', () => {
    expect(parsa(base({ B16: 'AUT', B17: 'CAP', B18: 'SOC', A19: 0, B19: 'ALL', I16: 'nota' })).delGiorno(1)).toHaveLength(0)
    expect(parsa(base({ C16: 'Rossi' })).delGiorno(1)).toHaveLength(0)
  })
})

describe('centralino, assistenze, righe estranee', () => {
  it('centralino: i turni dalla colonna B, due slot con i due orari o uno solo', () => {
    const d = parsa(base({ A6: 'CENTRALINO', B6: 'MATTINA', C6: 'Uno', A7: '8:30 - 13:30/13:30 - 18:30', B7: 'POMERIGGIO', C7: 'Due' }, 'LUN DIURNO 1')).delGiorno(1)
    expect(d.map((s) => [s.descrizione, s.titolare, s.orario])).toEqual([
      ['MATTINA', 'Uno', '8:30 - 13:30'],
      ['POMERIGGIO', 'Due', '13:30 - 18:30'],
    ])
    const n = parsa(base({ A6: 'CENTRALINO', B6: 'SERA', C6: 'Tre', A7: '18:30 - 23:30', B7: 'ALL', B8: 'ALL' })).delGiorno(1)
    expect(n.map((s) => [s.descrizione, s.orario])).toEqual([['SERA', '18:30 - 23:30']])
  })
  it('centralino: il turno non si deduce da DIURNO; niente in colonna B, uno slot senza descrizione', () => {
    expect(parsa(base({ A6: 'CENTRALINO', B6: 'NOTTE' }, 'LUN DIURNO 1')).delGiorno(1).map((s) => s.descrizione)).toEqual(['NOTTE'])
    const senza = parsa(base({ A6: 'CENTRALINO', C6: 'Neri', C7: 'Bianchi' }, 'LUN DIURNO 1')).delGiorno(1)
    expect(senza.map((s) => [s.descrizione, s.titolare])).toEqual([['', 'Neri']])
  })
  it('assistenza template ignorata; compilata col nome dalla seconda riga', () => {
    expect(parsa(base({ A6: 'ASSISTENZA' })).delGiorno(1)).toHaveLength(0)
    const s = parsa(base({ A6: 'ASSISTENZA', A7: 'Fiera del Libro' })).delGiorno(1)
    expect(s[0].descrizione).toBe('Fiera del Libro')
    expect(parsa(base({ A6: 'GETTONE', C7: 'Rossi' })).delGiorno(1)).toHaveLength(4)
  })
  it('USCITA MEZZI salta 6 righe', () => {
    const slots = parsa(base({ A6: 'USCITA MEZZI', A8: 'H24', A12: 'H24', C12: 'Rossi' })).delGiorno(1)
    expect(slots).toHaveLength(4)
    expect(slots[0].titolare).toBe('Rossi')
  })
})

describe('orari, ricerca, servizio', () => {
  const piano = parsa(
    base({
      A6: 'H24',
      A7: 'NOTTE',
      A8: '23.30 – 7.00',
      C6: 'Rossi Mario',
      D6: 'Verdi',
      C7: 'Bianchi',
      C8: 'Rossi Anna',
    }),
  )
  it('orario col punto e trattino lungo; notte che passa la mezzanotte', () => {
    const [inizio, fine] = piano.intervalloEvento(piano.delGiorno(1)[0]) ?? []
    expect(inizio).toEqual(new Date(2026, 6, 1, 23, 30))
    expect(fine).toEqual(new Date(2026, 6, 2, 7, 0))
    const fineMese = parsa({ 'VEN 31': { B2: '01/07/2026', A6: 'H24', A8: '23:30 - 6:00' } })
    expect(fineMese.intervalloEvento(fineMese.delGiorno(31)[0])?.[1]).toEqual(new Date(2026, 7, 1, 6, 0))
  })
  it('ora legale: un turno nella notte del cambio non diventa di 24 ore', () => {
    // 29 marzo 2026: in Italia alle 02:00 si va alle 03:00.
    const marzo = parsa({ 'DOM 29': { B2: '01/03/2026', A6: 'H24', A8: '02:00 - 03:00' } })
    const [inizio, fine] = marzo.intervalloEvento(marzo.delGiorno(29)[0]) ?? [new Date(0), new Date(0)]
    expect(fine.getTime() - inizio.getTime()).toBe(60 * 60_000)
    // Notte intera: finisce alle 8 dell'orologio, anche se dura un'ora meno.
    const notte = parsa({ 'SAB 28': { B2: '01/03/2026', A6: 'H24', A8: '20:00 - 08:00' } })
    expect(notte.intervalloEvento(notte.delGiorno(28)[0])?.[1]).toEqual(new Date(2026, 2, 29, 8, 0))
  })
  it('senza orario o fuori scala niente intervallo', () => {
    const p = parsa(base({ A6: 'H24', A8: '25:00 - 26:00' }))
    expect(p.intervalloEvento(p.delGiorno(1)[0])).toBeNull()
  })
  it('cercaNome trova tutte le comparse; slotInServizio no il titolare sostituito', () => {
    expect(piano.cercaNome('rossi').map((s) => s.ruolo)).toEqual(['autista', 'terzo'])
    expect(piano.cercaNome('  ')).toEqual([])
    expect(piano.slotInServizio('rossi').map((s) => s.ruolo)).toEqual(['terzo'])
    expect(piano.giorniInServizio('verdi')).toEqual(new Set([1]))
    expect(piano.giorniInServizio('')).toEqual(new Set())
  })
  it('la ricerca ignora maiuscole e accenti', () => {
    expect(perRicerca('Nicolò ÀRÉ')).toBe('nicolo are')
    const p = parsa(base({ A6: 'H24', C6: 'Nicolò Bianchi' }))
    expect(p.cercaNome('nicolo')).toHaveLength(1)
    expect(p.giorniInServizio('NICOLO')).toEqual(new Set([1]))
  })
  it('buchiDelGiorno senza i ruoli esclusi', () => {
    expect(piano.buchiDelGiorno(1).map((s) => s.ruolo)).toEqual(['quarto'])
    expect(piano.buchiDelGiorno(1, new Set(['quarto']))).toEqual([])
  })
})

describe('note e cache', () => {
  it('nota per riga; una nota non copre un buco', () => {
    const slots = parsa(base({ A6: 'H24', I6: 'in ritardo', I9: 'manca' })).delGiorno(1)
    expect(ruolo(slots, 'autista')?.note).toBe('in ritardo')
    const quarto = ruolo(slots, 'quarto')
    expect(quarto?.note).toBe('manca')
    expect(quarto && buco(quarto)).toBe(true)
  })
  it('roundtrip della cache, anche vecchia (con fascia, senza note); valori sconosciuti lanciano', () => {
    const p = parsa(base({ A6: 'H24', A8: '18:30 - 23:30', C6: 'Rossi', I6: 'x' }))
    const copia = PianoMensile.fromMap(JSON.parse(JSON.stringify(p.toMap())))
    expect(copia.toMap()).toEqual(p.toMap())
    expect(copia.intervalloEvento(copia.delGiorno(1)[0])).toEqual(p.intervalloEvento(p.delGiorno(1)[0]))
    const vecchia = { anno: 2026, mese: 7, slots: [{ giorno: 1, blocco: 1, macro: 'H24', ruolo: 'cs', fascia: 'sera', titolare: 'A', sostituti: '' }] }
    expect(PianoMensile.fromMap(vecchia).delGiorno(1)[0].note).toBe('')
    expect(() => PianoMensile.fromMap({ ...vecchia, slots: [{ ...vecchia.slots[0], ruolo: 'pilota' }] })).toThrow()
  })
})

describe('foglio reale', () => {
  it('blocchi H24 sera/notte, template vuoti e centralino sera', () => {
    const celle: Celle = {
      B2: '1/7/2026',
      D2: 'SERA/NOTTE',
      A4: 'Turno del MERCOLEDI',
      B4: 'QUAL.',
      C4: 'NOMINATIVO',
      D4: 'SOSTITUZIONE',
      A6: 'H24', B6: 'AUT', C6: 'GUARNIERI BAR',
      A7: 'SERA', B7: 'CAP', C7: 'PIANTELLI CRI',
      A8: '18:30 - 23:30', B8: 'SOC', C8: 'TANDI SIM',
      A9: '5,0', B9: 'ALL', C9: 'GRANCHI PAO',
      A11: 'H24', B11: 'AUT', C11: 'VOLPE BAR', D11: 'CHIERICI',
      A12: 'NOTTE', B12: 'CAP', C12: 'PIANTELLI CRI',
      A13: '23:30 - 6:00', B13: 'SOC', C13: 'MARRUNCHEDDU MAR',
      A14: '6,5', B14: 'ALL', C14: 'GRANCHI PAO',
      A31: 'Centralino', B31: 'SERA', C31: 'LANDRIANI SER',
      A32: '18:30 - 23:30', B32: 'ALL',
      A33: '5,0', B33: 'ALL',
    }
    for (const r0 of [16, 21, 26]) {
      ;['AUT', 'CAP', 'SOC', 'ALL'].forEach((e, i) => (celle[`B${r0 + i}`] = e))
      celle[`A${r0 + 3}`] = '0,0'
    }
    const p = parsa({ 'MER 1': celle })
    const slots = p.delGiorno(1)
    expect(slots).toHaveLength(9)
    const sera = slots.filter((s) => s.blocco === 1)
    expect(sera.every((s) => s.macro === 'H24' && s.descrizione === 'SERA' && s.orario === '18:30 - 23:30')).toBe(true)
    const notte = slots.filter((s) => s.blocco === 2)
    expect(notte.every((s) => s.descrizione === 'NOTTE' && s.orario === '23:30 - 6:00')).toBe(true)
    const autista = ruolo(notte, 'autista')
    expect([autista?.titolare, autista?.sostituti]).toEqual(['VOLPE BAR', 'CHIERICI'])
    expect(autista && p.intervalloEvento(autista)).toEqual([new Date(2026, 6, 1, 23, 30), new Date(2026, 6, 2, 6, 0)])
    const centralino = slots.filter((s) => s.blocco === 3)
    expect(centralino.map((s) => [s.ruolo, s.descrizione, s.orario, s.titolare])).toEqual([['centralino', 'SERA', '18:30 - 23:30', 'LANDRIANI SER']])
  })
})

import { campoDaRiga, campoSpeciale, etaDi, etichetta, formatNumeroCampo, pulisci, sessoDi, TIPO, type CampoServizio } from '../dati/campi'
import { decodificaCampi, decodificaListaId, RUOLI } from '../dati/modelli'
import type { Db, Riga } from '../db/tipi'
import { timestampFile } from './formato'

// Esportazioni da leggere fuori dall'app (lib/db/backup.dart e
// lib/utils/servizi_csv.dart): non si reimportano.

async function campiServizio(db: Db): Promise<CampoServizio[]> {
  return (await db.query('SELECT * FROM campi_servizio ORDER BY ordine ASC, nome ASC')).map(campoDaRiga)
}

async function mappa(db: Db, sql: string): Promise<Map<string, string>> {
  return new Map((await db.query<{ id: string; nome: string }>(sql)).map((r) => [r.id, r.nome]))
}

/**
 * Turni e assistenze con i nomi al posto degli id e i servizi dentro ogni
 * turno. I campi personalizzati ci sono tutti, anche i nascosti: è una
 * copia dei dati, non una schermata.
 */
export async function esportaSemplificato(db: Db): Promise<{ contenuto: string; nome: string }> {
  const associazioni = await mappa(db, 'SELECT id, nome FROM associazioni')
  const persone = await mappa(db, "SELECT id, cognome || ' ' || nome AS nome FROM persone")
  const tipologie = await mappa(db, 'SELECT id, nome FROM tipologie_turno')
  const campi = await campiServizio(db)

  const leggibili = (grezzo: unknown) => {
    const valori = decodificaCampi(grezzo)
    const fuori: Record<string, string> = {}
    for (const c of campi) {
      const e = etichetta(c, valori[c.id])
      if (e !== null) fuori[c.nome] = e
    }
    return fuori
  }
  const equipaggio = (r: Riga) => {
    const e: Record<string, string | null> = {}
    for (const parte of [1, 2]) {
      for (const ruolo of RUOLI) {
        const id = r[`eq${parte}_${ruolo.chiave}_id`]
        e[`eq${parte}_${ruolo.chiave}`] = typeof id === 'string' ? (persone.get(id) ?? null) : null
      }
    }
    return e
  }

  const servizi = new Map<string, Riga[]>()
  for (const s of await db.query(
    'SELECT s.*, o.nome AS ospedale_nome FROM servizi s LEFT JOIN ospedali o ON o.id = s.ospedale_id ORDER BY s.ordine ASC',
  )) {
    const lista = servizi.get(s.turno_id as string)
    if (lista) lista.push(s)
    else servizi.set(s.turno_id as string, [s])
  }

  const turni = (await db.query('SELECT * FROM turni ORDER BY data DESC, created_at DESC')).map((t) => ({
    associazione: associazioni.get(t.associazione_id as string) ?? null,
    numero_progressivo: t.numero_progressivo,
    data: t.data,
    ore: t.ore,
    tipologie: decodificaListaId(t.tipologie)
      .map((id) => tipologie.get(id))
      .filter((n): n is string => n !== undefined),
    num_servizi: t.num_servizi,
    cambio_meta: t.cambio_meta === 1,
    orario: t.orario,
    note: t.note,
    ...equipaggio(t),
    servizi: (servizi.get(t.id as string) ?? []).map((s) => ({
      codice_chiamata: s.codice_chiamata,
      codice_uscita: s.codice_uscita,
      ospedale: s.ospedale_nome,
      descrizione: s.descrizione,
      campi: leggibili(s.campi),
      ordine: s.ordine,
    })),
  }))
  const assistenze = (await db.query('SELECT * FROM assistenze ORDER BY data DESC, created_at DESC')).map((a) => ({
    associazione: associazioni.get(a.associazione_id as string) ?? null,
    numero_progressivo: a.numero_progressivo,
    data: a.data,
    ore: a.ore,
    orario: a.orario,
    note: a.note,
    ...equipaggio(a),
  }))
  return {
    contenuto: JSON.stringify({ turni, assistenze }, null, 2),
    nome: `ambuturni_export_${timestampFile()}.json`,
  }
}

/** Un servizio con i dati del suo turno, già in testo leggibile. */
export interface RigaServizioCsv {
  data: string
  numeroTurno: number | null
  associazione: string | null
  tipologie: string
  orario: string | null
  /** Posizione nel turno, da 1. */
  numeroServizio: number
  codiceChiamata: string | null
  codiceUscita: string | null
  ospedale: string | null
  citta: string | null
  descrizione: string | null
  campi: Record<string, unknown>
}

/** Colonne di un campo: due per lo speciale, una per riga per la tabella orari. */
function intestazioni(c: CampoServizio): string[] {
  if (campoSpeciale(c)) return ['Sesso', 'Età']
  if (c.tipo === TIPO.tabellaOrari) return c.opzioni.map((o) => `${c.nome} - ${o.nome}`)
  return [c.nome]
}

function valori(c: CampoServizio, valore: unknown): (string | null)[] {
  if (c.tipo === TIPO.tabellaOrari) {
    const orari = (pulisci(c, valore) as Record<string, string> | null) ?? {}
    return c.opzioni.map((o) => orari[o.id] ?? null)
  }
  if (campoSpeciale(c)) {
    const v = pulisci(c, valore)
    const eta = etaDi(c, v)
    return [sessoDi(c, v)?.nome ?? null, eta === null ? null : formatNumeroCampo(eta)]
  }
  return [etichetta(c, valore)]
}

/**
 * Tra virgolette se contiene separatore, virgolette o a capo; virgolette
 * raddoppiate. Un testo che comincia con = + - @ (o tab, a capo) Excel lo
 * eseguirebbe come formula all'apertura, per esempio =HYPERLINK(...) che
 * manda fuori il contenuto delle celle: si mette un apice davanti, la difesa
 * consigliata da OWASP. I numeri negativi restano numeri.
 */
const cella = (v: string | null) => {
  let s = v ?? ''
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s)) s = `'${s}`
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
const riga = (celle: (string | null)[]) => `${celle.map(cella).join(';')}\r\n`
const dataIt = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/**
 * CSV per Excel e LibreOffice in italiano: punto e virgola (la virgola è
 * il separatore decimale), date GG/MM/AAAA, BOM UTF-8 in testa (senza,
 * Excel legge male gli accenti) e righe chiuse da CRLF.
 */
export function serviziInCsv(righe: RigaServizioCsv[], campi: CampoServizio[]): string {
  let fuori =
    '﻿' +
    riga([
      'Data', 'Turno n.', 'Associazione', 'Tipologia', 'Orario turno', 'Servizio n.',
      'Codice chiamata', 'Codice uscita', 'Ospedale', 'Città', 'Descrizione',
      ...campi.flatMap(intestazioni),
    ])
  for (const r of righe) {
    fuori += riga([
      dataIt(r.data),
      r.numeroTurno === null ? null : String(r.numeroTurno),
      r.associazione,
      r.tipologie,
      r.orario,
      String(r.numeroServizio),
      r.codiceChiamata,
      r.codiceUscita,
      r.ospedale,
      r.citta,
      r.descrizione,
      ...campi.flatMap((c) => valori(c, r.campi[c.id])),
    ])
  }
  return fuori
}

export async function esportaServiziCsv(db: Db): Promise<{ contenuto: string; nome: string }> {
  const tipologie = await mappa(db, 'SELECT id, nome FROM tipologie_turno')
  const campi = await campiServizio(db)
  const righe = await db.query(`
    SELECT s.*, t.data AS turno_data, t.numero_progressivo AS turno_numero,
           t.tipologie AS turno_tipologie, t.orario AS turno_orario,
           a.nome AS associazione_nome, o.nome AS ospedale_nome, o.citta AS ospedale_citta
    FROM servizi s
    JOIN turni t ON t.id = s.turno_id
    LEFT JOIN associazioni a ON a.id = t.associazione_id
    LEFT JOIN ospedali o ON o.id = s.ospedale_id
    ORDER BY t.data ASC, t.created_at ASC, t.id ASC, s.ordine ASC`)
  // Il numero del servizio è la posizione nel turno, contata qui: `ordine`
  // può avere buchi dopo le eliminazioni.
  let precedente: string | null = null
  let numero = 0
  const testo = (v: unknown) => (typeof v === 'string' ? v : null)
  const servizi: RigaServizioCsv[] = righe.map((r) => {
    numero = r.turno_id === precedente ? numero + 1 : 1
    precedente = r.turno_id as string
    return {
      data: r.turno_data as string,
      numeroTurno: typeof r.turno_numero === 'number' ? r.turno_numero : null,
      associazione: testo(r.associazione_nome),
      tipologie: decodificaListaId(r.turno_tipologie)
        .map((id) => tipologie.get(id))
        .filter((n): n is string => n !== undefined)
        .join(', '),
      orario: testo(r.turno_orario),
      numeroServizio: numero,
      codiceChiamata: testo(r.codice_chiamata),
      codiceUscita: testo(r.codice_uscita),
      ospedale: testo(r.ospedale_nome),
      citta: testo(r.ospedale_citta),
      descrizione: testo(r.descrizione),
      campi: decodificaCampi(r.campi),
    }
  })
  return { contenuto: serviziInCsv(servizi, campi), nome: `ambuturni_servizi_${timestampFile()}.csv` }
}

import { strFromU8, unzipSync } from 'fflate'

// Lettore XLSX minimo: solo i valori delle celle, che è tutto quello che
// serve al Piano turni. Un .xlsx è uno zip di file XML; qui si leggono
// elenco delle schede, stringhe condivise e celle, con espressioni regolari
// invece di un parser DOM, così gira uguale nel browser, in un worker e nei
// test. Al posto di SheetJS o del package excel di Flutter: pesano molto e
// fanno molto di più di quello che serve.

export type ValoreCella = string | number | boolean
/** Righe e colonne da 0: righe[r][c] è la cella in riga r+1, colonna c. */
export type Foglio = (ValoreCella | null)[][]

const ENTITA: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

/** Entità XML e gli escape `_xHHHH_` di OOXML (per esempio `_x000D_`, il ritorno a capo). */
function decodifica(testo: string): string {
  return testo
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tutto, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1)))
      return ENTITA[e] ?? tutto
    })
    .replace(/_x([0-9a-f]{4})_/gi, (_, h: string) => String.fromCharCode(Number.parseInt(h, 16)))
}

/** Testo di un nodo con eventuali parti formattate (<r><t>…</t></r>), senza la pronuncia (<rPh>). */
function testoRicco(xml: string): string {
  const senzaPronuncia = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  let testo = ''
  for (const m of senzaPronuncia.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) testo += m[1] ?? ''
  return decodifica(testo)
}

function attributo(tag: string, nome: string): string | null {
  const m = new RegExp(`(?:^|\\s)${nome}="([^"]*)"`).exec(tag)
  return m ? decodifica(m[1]) : null
}

/** "AB12" -> colonna 27 (da 0), riga 12 (da 1). */
function coordinate(rif: string): { colonna: number; riga: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(rif)
  if (!m) return null
  let colonna = 0
  for (const c of m[1]) colonna = colonna * 26 + (c.charCodeAt(0) - 64)
  return { colonna: colonna - 1, riga: Number(m[2]) }
}

function leggiFoglio(xml: string, condivise: string[]): Foglio {
  const righe: Foglio = []
  let rigaSequenziale = 0
  for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number(attributo(r[1], 'r')) || rigaSequenziale + 1
    rigaSequenziale = numero
    const celle: (ValoreCella | null)[] = []
    let colonnaSequenziale = -1
    for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const rif = attributo(c[1], 'r')
      const colonna = (rif ? coordinate(rif)?.colonna : undefined) ?? colonnaSequenziale + 1
      colonnaSequenziale = colonna
      const tipo = attributo(c[1], 't')
      const corpo = c[2] ?? ''
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1]
      let valore: ValoreCella | null = null
      if (tipo === 'inlineStr') valore = testoRicco(/<is>([\s\S]*?)<\/is>/.exec(corpo)?.[1] ?? '')
      else if (v === undefined) valore = null
      else if (tipo === 's') valore = condivise[Number(v)] ?? ''
      else if (tipo === 'str' || tipo === 'e') valore = decodifica(v)
      else if (tipo === 'b') valore = v === '1'
      else {
        const n = Number(v)
        valore = Number.isFinite(n) ? n : decodifica(v)
      }
      if (valore !== null) celle[colonna] = valore
    }
    righe[numero - 1] = Array.from(celle, (x) => x ?? null)
  }
  return Array.from(righe, (x) => x ?? [])
}

/** Le schede del file, nell'ordine del workbook. Lancia se non è un XLSX. */
export function leggiXlsx(byte: Uint8Array): Map<string, Foglio> {
  let file: Record<string, Uint8Array>
  try {
    file = unzipSync(byte)
  } catch {
    throw new Error('Il file scaricato non è un XLSX valido.')
  }
  const testo = (nome: string) => (file[nome] ? strFromU8(file[nome]) : null)
  const workbook = testo('xl/workbook.xml')
  if (!workbook) throw new Error('Il file scaricato non è un XLSX valido.')

  const destinazioni = new Map<string, string>()
  for (const m of (testo('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attributo(m[1], 'Id')
    const target = attributo(m[1], 'Target')
    // Il percorso può essere relativo a xl/ o assoluto dalla radice dello zip.
    if (id && target) destinazioni.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  }
  const condivise = [...(testo('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => testoRicco(m[1]))

  const fogli = new Map<string, Foglio>()
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const nome = attributo(m[1], 'name')
    const id = /\s[\w]+:id="([^"]*)"/.exec(m[1])?.[1]
    const percorso = id ? destinazioni.get(id) : undefined
    const xml = percorso ? testo(percorso) : null
    if (nome !== null && xml !== null) fogli.set(nome, leggiFoglio(xml, condivise))
  }
  return fogli
}

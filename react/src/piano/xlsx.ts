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

/**
 * Entità XML e gli escape `_xHHHH_` di OOXML (per esempio `_x000D_`, il
 * ritorno a capo). Due passaggi in quest'ordine di proposito: prima l'XML,
 * poi l'escape di OOXML, che sta nel testo già decodificato (un `_` scritto
 * apposta diventa `_x005F_`). Un'entità con un codice impossibile resta com'è:
 * String.fromCodePoint lancerebbe, e tutto il foglio non si leggerebbe.
 */
function decodifica(testo: string): string {
  return testo
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tutto, e: string) => {
      if (e[0] !== '#') return ENTITA[e] ?? tutto
      const codice = e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1))
      return Number.isInteger(codice) && codice >= 0 && codice <= 0x10ffff ? String.fromCodePoint(codice) : tutto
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

/** Valore di un attributo, tra virgolette doppie o singole (l'XML ammette tutte e due). */
function attributo(tag: string, nome: string): string | null {
  const m = new RegExp(`(?:^|\\s)${nome}=(?:"([^"]*)"|'([^']*)')`).exec(tag)
  return m ? decodifica(m[1] ?? m[2]) : null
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
      // <v></v> vuoto è una cella vuota: Number('') varrebbe 0, e la cella
      // mostrerebbe "0" al posto di un nome.
      else if (v === undefined || v === '') valore = null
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

/**
 * Limite per ogni file dentro lo zip, decompresso. Un foglio dei turni vero
 * ne usa pochi MB; un file costruito apposta (zip bomb) dichiarerebbe GB e
 * finirebbe la memoria del worker.
 */
const MAX_FILE_DECOMPRESSO = 50 * 1024 * 1024

/** Percorso dentro lo zip di un Target: relativo a xl/ (anche con ../) o assoluto dalla radice. */
function risolviPercorso(target: string): string {
  const parti = target.startsWith('/') ? [] : ['xl']
  for (const p of target.split('/')) {
    if (p === '..') parti.pop()
    else if (p && p !== '.') parti.push(p)
  }
  return parti.join('/')
}

/**
 * Le schede del file, nell'ordine del workbook. Lancia se non è un XLSX o
 * se un file dentro è troppo grande. Con [tieni] si decomprimono e si
 * leggono solo le schede che servono (il Piano turni ignora le altre).
 */
export function leggiXlsx(byte: Uint8Array, tieni: (nome: string) => boolean = () => true): Map<string, Foglio> {
  const estrai = (vuoi: (nome: string) => boolean): Record<string, Uint8Array> => {
    let troppoGrande = false
    let file: Record<string, Uint8Array>
    try {
      file = unzipSync(byte, {
        filter: (f) => {
          if (!vuoi(f.name)) return false
          if (f.originalSize > MAX_FILE_DECOMPRESSO) troppoGrande = true
          return !troppoGrande
        },
      })
    } catch {
      throw new Error('Il file scaricato non è un XLSX valido.')
    }
    if (troppoGrande) throw new Error('Il file scaricato è troppo grande per essere un foglio dei turni.')
    return file
  }
  const indice = estrai((n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml')
  const testo = (file: Record<string, Uint8Array>, nome: string) => (file[nome] ? strFromU8(file[nome]) : null)
  const workbook = testo(indice, 'xl/workbook.xml')
  if (!workbook) throw new Error('Il file scaricato non è un XLSX valido.')

  const destinazioni = new Map<string, string>()
  for (const m of (testo(indice, 'xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attributo(m[1], 'Id')
    const target = attributo(m[1], 'Target')
    if (id && target) destinazioni.set(id, risolviPercorso(target))
  }

  // Prima i nomi delle schede (con il loro file), poi si decomprimono solo
  // quelle scelte.
  const schede: { nome: string; percorso: string }[] = []
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const nome = attributo(m[1], 'name')
    const id = /\s[\w]+:id=(?:"([^"]*)"|'([^']*)')/.exec(m[1])
    const percorso = id ? destinazioni.get(id[1] ?? id[2]) : undefined
    if (nome !== null && percorso && tieni(nome)) schede.push({ nome, percorso })
  }
  const percorsi = new Set(schede.map((x) => x.percorso))
  const contenuti = estrai((n) => percorsi.has(n))
  const condivise = [...(testo(indice, 'xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => testoRicco(m[1]))

  const fogli = new Map<string, Foglio>()
  for (const { nome, percorso } of schede) {
    const xml = testo(contenuti, percorso)
    if (xml !== null) fogli.set(nome, leggiFoglio(xml, condivise))
  }
  return fogli
}

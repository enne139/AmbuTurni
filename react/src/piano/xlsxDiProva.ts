import { strToU8, zipSync } from 'fflate'

// Costruisce in memoria un .xlsx minimo per i test: niente file binari nel
// repo, ogni test dichiara le celle che gli servono (come i test Flutter,
// che usano il package excel). Testi come stringhe condivise, numeri come
// numeri: le due forme che arrivano dall'export di Google.

export type Celle = Record<string, string | number>

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export function creaXlsx(fogli: Record<string, Celle>): Uint8Array {
  const condivise: string[] = []
  const indice = (s: string) => {
    const i = condivise.indexOf(s)
    if (i >= 0) return i
    condivise.push(s)
    return condivise.length - 1
  }
  const nomi = Object.keys(fogli)
  const file: Record<string, Uint8Array> = {}
  nomi.forEach((nome, n) => {
    const righe = new Map<number, string[]>()
    const ordinate = Object.entries(fogli[nome]).sort(([a], [b]) => {
      const ra = Number(/\d+/.exec(a)?.[0])
      const rb = Number(/\d+/.exec(b)?.[0])
      return ra - rb || a.length - b.length || a.localeCompare(b)
    })
    for (const [rif, valore] of ordinate) {
      const r = Number(/\d+/.exec(rif)?.[0])
      const cella = typeof valore === 'number' ? `<c r="${rif}"><v>${valore}</v></c>` : `<c r="${rif}" t="s"><v>${indice(valore)}</v></c>`
      righe.set(r, [...(righe.get(r) ?? []), cella])
    }
    const xmlRighe = [...righe].map(([r, celle]) => `<row r="${r}">${celle.join('')}</row>`).join('')
    file[`xl/worksheets/sheet${n + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRighe}</sheetData></worksheet>`,
    )
  })
  file['xl/workbook.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomi
      .map((nome, n) => `<sheet name="${esc(nome)}" sheetId="${n + 1}" r:id="rId${n + 1}"/>`)
      .join('')}</sheets></workbook>`,
  )
  file['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nomi
      .map((_, n) => `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n + 1}.xml"/>`)
      .join('')}</Relationships>`,
  )
  file['xl/sharedStrings.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${condivise.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`,
  )
  return zipSync(file)
}

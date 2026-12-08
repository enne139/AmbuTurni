import { MESI } from './format'

// Raggruppamento e filtri dei comunicati (lib/utils/comunicati.dart).

export type Comunicato = Record<string, unknown>

/**
 * Data dai primi 8 caratteri del nome file ("AAAAMMGG", la convenzione
 * con cui l'associazione nomina i PDF). null se non è una data vera.
 */
export function dataDaNomeFile(nome: unknown): Date | null {
  if (typeof nome !== 'string' || nome.length < 8) return null
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(nome)
  if (!m) return null
  const [anno, mese, giorno] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mese < 1 || mese > 12 || giorno < 1 || giorno > 31) return null
  const d = new Date(anno, mese - 1, giorno)
  // Date sposta un 31 aprile al primo maggio: se il giorno non torna non è una data.
  return d.getFullYear() === anno && d.getMonth() === mese - 1 && d.getDate() === giorno ? d : null
}

/**
 * Data per ordinare: quella nel nome file, altrimenti il caricamento, poi
 * una data fissa nel passato. Un comunicato non sparisce mai dai gruppi.
 */
export function dataComunicato(c: Comunicato): Date {
  const daNome = dataDaNomeFile(c.fileName)
  if (daNome) return daNome
  if (typeof c.createdAt === 'string') {
    const d = new Date(c.createdAt)
    if (!Number.isNaN(d.getTime())) return d
  }
  return new Date(1970, 0, 1)
}

/** Gruppi "Mese AAAA", dal più recente, coi comunicati in ordine di data decrescente. */
export function raggruppaPerMese(comunicati: Comunicato[]): Map<string, Comunicato[]> {
  const ordinati = [...comunicati].sort((a, b) => dataComunicato(b).getTime() - dataComunicato(a).getTime())
  const gruppi = new Map<string, Comunicato[]>()
  for (const c of ordinati) {
    const d = dataComunicato(c)
    const chiave = `${MESI[d.getMonth()]} ${d.getFullYear()}`
    const lista = gruppi.get(chiave)
    if (lista) lista.push(c)
    else gruppi.set(chiave, [c])
  }
  return gruppi
}

/** Tag di un comunicato; un valore strano diventa lista vuota invece di rompere la schermata. */
export function tagsDi(c: Comunicato): string[] {
  return Array.isArray(c.tags) ? c.tags.filter((t): t is string => typeof t === 'string') : []
}

export function tuttiTag(comunicati: Comunicato[]): string[] {
  const tutti = new Set(comunicati.flatMap(tagsDi))
  return [...tutti].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
}

/**
 * Ricerca su nome file e titolo, in AND col filtro tag. Basta UNO dei tag
 * scelti (OR): con più tag si vuole allargare, non restringere.
 */
export function filtraComunicati(comunicati: Comunicato[], ricerca = '', tag: Set<string> = new Set()): Comunicato[] {
  const q = ricerca.trim().toLowerCase()
  return comunicati.filter((c) => {
    if (tag.size > 0 && !tagsDi(c).some((t) => tag.has(t))) return false
    if (!q) return true
    const nome = typeof c.fileName === 'string' ? c.fileName.toLowerCase() : ''
    const titolo = typeof c.titolo === 'string' ? c.titolo.toLowerCase() : ''
    return nome.includes(q) || titolo.includes(q)
  })
}

/** Byte in B/KB/MB/GB; '—' se manca. */
export function dimensioneLeggibile(valore: unknown): string {
  const byte = typeof valore === 'number' ? valore : Number.parseInt(String(valore), 10) || 0
  if (byte <= 0) return '—'
  const unita = ['B', 'KB', 'MB', 'GB']
  let v = byte
  let i = 0
  while (v >= 1024 && i < unita.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${unita[i]}`
}

// Formattazione di date e ore, uguale alla versione Flutter (lib/utils/format.dart).

export const MESI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
]
export const GIORNI_SETTIMANA = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

/** "AAAA-MM-GG" -> "GG/MM/AAAA"; '—' se manca, il testo com'è se non è una data. */
export function formatData(iso: string | null | undefined): string {
  if (!iso) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/** Ore decimali in "Xh" o "Xh YYm" (8.5 -> "8h 30m"); '—' se mancano. */
export function formatOre(ore: number | null | undefined): string {
  if (ore === null || ore === undefined) return '—'
  let h = Math.floor(ore)
  let m = Math.round((ore - h) * 60)
  if (m === 60) {
    // 7.999 arrotonda a 60 minuti: meglio "8h" che "7h 60m".
    h += 1
    m = 0
  }
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}m`
}

/**
 * "8", "8,5", "8.5", "8h", "8h 30m" in ore decimali; null se vuoto o non
 * valido. Il modulo lo usa per dire che il formato è sbagliato invece di
 * perdere le ore in silenzio.
 */
export function parseOre(testo: string | null | undefined): number | null {
  if (!testo || !testo.trim()) return null
  const s = testo.trim().replace(',', '.')
  const hm = /^(\d+)h\s*(\d+)?m?$/.exec(s)
  if (hm) return Number(hm[1]) + Number(hm[2] ?? 0) / 60
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null
  return Number(s)
}

/**
 * Durata in ore di un orario come "18:30 - 23:30" (anche "8.30-14:00",
 * "8 - 14" o col trattino lungo), null se il testo non contiene un
 * intervallo riconoscibile. Un turno che passa la mezzanotte ("23:30 -
 * 7:00") finisce il giorno dopo, e inizio uguale alla fine ("8:00 - 8:00")
 * vale 24 ore, come un H24. Serve all'icona "calcola" del campo Ore: le ore
 * restano un campo a parte e si calcolano solo quando l'utente lo chiede.
 */
export function oreDaOrario(orario: string | null | undefined): number | null {
  if (!orario) return null
  // Niente cifre, ":" o "." subito prima o dopo: senza questi limiti
  // "18:3 - 23:30" leggeva solo "3 - 23:30" e dava 20,5 ore.
  const m = /(?<![\d:.])(\d{1,2})(?:[:.](\d{2}))?\s*[-–]\s*(\d{1,2})(?:[:.](\d{2}))?(?![\d:.])/.exec(orario)
  if (!m) return null
  const [oraInizio, minInizio, oraFine, minFine] = [m[1], m[2], m[3], m[4]].map((v) => Number(v ?? 0))
  if (oraInizio > 24 || oraFine > 24 || minInizio > 59 || minFine > 59) return null
  let minuti = oraFine * 60 + minFine - (oraInizio * 60 + minInizio)
  if (minuti <= 0) minuti += 24 * 60
  return minuti / 60
}

/** Numero a due cifre: 7 -> "07". */
export const due = (n: number) => String(n).padStart(2, '0')

/** Testo senza spazi ai lati, o null se resta vuoto: nel database "niente" è null, non "". */
export const pulito = (s: string | null | undefined) => (s?.trim() ? s.trim() : null)

/** Data locale in "AAAA-MM-GG", lo stesso formato della colonna `data`. */
export function dataIso(d: Date): string {
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

export const oggiIso = () => dataIso(new Date())

/**
 * "AAAA-MM-GG" in una Date locale a mezzanotte; null se non è una data
 * vera. "2026-02-31" è null: Date la sposterebbe in silenzio al 3 marzo.
 */
export function daIso(iso: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  if (!m) return null
  const [anno, mese, giorno] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(anno, mese - 1, giorno)
  return d.getFullYear() === anno && d.getMonth() === mese - 1 && d.getDate() === giorno ? d : null
}

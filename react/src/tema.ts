import { alpha, createTheme, type Theme } from '@mui/material/styles'
import { leggiBool, PREF } from './utils/prefs'

// Colori della versione Flutter (lib/utils/theme.dart): stessa identità, così
// chi passa da una versione all'altra ritrova l'app che conosce. Il rosso
// primario resta uguale in tutti e due i temi.
export const COLORI = {
  primario: '#e94560',
  sfondoScuro: '#1a1a2e',
  superficieScura: '#16213e',
  bordoScuro: '#2a2a4e',
  sfondoChiaro: '#F2F2F7',
  testoChiaro: '#1A1A2E',
  bordoChiaro: '#E0E0E8',
}

/** Palette per associazioni e tipologie (kColorPalette in Flutter). */
export const PALETTE = [
  '#E53935', '#FB8C00', '#FDD835', '#43A047',
  '#00897B', '#1E88E5', '#3949AB', '#8E24AA',
  '#D81B60', '#6D4C41', '#757575',
]

export function creaTema(scuro: boolean): Theme {
  return createTheme({
    palette: scuro
      ? {
          mode: 'dark',
          primary: { main: COLORI.primario },
          background: { default: COLORI.sfondoScuro, paper: COLORI.superficieScura },
          divider: COLORI.bordoScuro,
          error: { main: '#CF6679' },
        }
      : {
          mode: 'light',
          primary: { main: COLORI.primario },
          background: { default: COLORI.sfondoChiaro, paper: '#ffffff' },
          text: { primary: COLORI.testoChiaro },
          divider: COLORI.bordoChiaro,
          error: { main: '#B00020' },
        },
    shape: { borderRadius: 12 },
    components: {
      MuiCard: {
        defaultProps: { variant: 'outlined' },
      },
      MuiPaper: {
        // Niente sovrapposizione chiara che MUI mette sulle superfici scure:
        // le card devono avere il blu di kSurface come in Flutter.
        styleOverrides: { root: { backgroundImage: 'none' } },
      },
      MuiAppBar: {
        // Barra in alto del colore delle card, senza ombra, come l'AppBar Flutter.
        defaultProps: { elevation: 0, color: 'inherit' },
        styleOverrides: { root: ({ theme }) => ({ backgroundColor: theme.palette.background.paper }) },
      },
      MuiTextField: { defaultProps: { fullWidth: true } },
      MuiOutlinedInput: {
        // Campi pieni col colore delle card e bordo sottile, come
        // l'inputDecorationTheme della versione Flutter.
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.palette.background.paper,
            borderRadius: 8,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.divider },
          }),
        },
      },
      MuiChip: { styleOverrides: { root: { borderRadius: 8 } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 12 } } },
      MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
      MuiToggleButton: { styleOverrides: { root: { textTransform: 'none' } } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none' } } },
      MuiFab: { defaultProps: { color: 'primary' } },
      MuiBottomNavigation: {
        styleOverrides: { root: ({ theme }) => ({ backgroundColor: theme.palette.background.paper }) },
      },
    },
  })
}

/**
 * Colore del testo principale con trasparenza: sostituisce le sfumature
 * white70/54/38/24/12 della versione Flutter (coloreTesto) in tutti e due i temi.
 */
export const coloreTesto = (t: Theme, a = 1) => alpha(t.palette.text.primary, a)

const COLORI_CODICE: Record<string, string> = {
  verde: '#4CAF50',
  giallo: '#FFEB3B',
  rosso: '#F44336',
  dimissione: '#2196F3',
  nero: '#424242',
  vuoto: '#757575',
  rifiuto: '#FF9800',
}

/** Colore di un codice chiamata o uscita; grigio se sconosciuto. */
export const coloreCodice = (codice: string | null | undefined) =>
  (codice && COLORI_CODICE[codice.toLowerCase()]) || '#9E9E9E'

/**
 * "#RRGGBB" o "#AARRGGBB" (formato della versione Flutter) in un colore CSS,
 * oppure null se il valore non è valido.
 */
export function coloreDaHex(hex: string | null | undefined): string | null {
  if (!hex) return null
  const h = hex.startsWith('#') ? hex.slice(1) : hex
  if (/^[0-9a-fA-F]{6}$/.test(h)) return `#${h}`
  // In Flutter l'alfa sta davanti (ARGB), in CSS dietro (RGBA).
  if (/^[0-9a-fA-F]{8}$/.test(h)) return `#${h.slice(2)}${h.slice(0, 2)}`
  return null
}

export type ModalitaTema = 'sistema' | 'chiaro' | 'scuro'

/**
 * Preferenza del tema con la stessa chiave della versione Flutter:
 * null = segue il sistema, true = chiaro, false = scuro.
 */
export function leggiModalitaTema(): ModalitaTema {
  const chiara = leggiBool(PREF.modalitaChiara)
  return chiara === null ? 'sistema' : chiara ? 'chiaro' : 'scuro'
}

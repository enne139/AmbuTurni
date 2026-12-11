import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

// Dialoghi e avvisi come promesse: `await conferma(...)` al posto di
// showDialog, `avvisa(...)` al posto di ScaffoldMessenger. Un solo provider
// in cima all'app, così ogni schermata li usa senza stato proprio.

export interface OpzioniConferma {
  titolo: string
  testo?: ReactNode
  conferma?: string
  annulla?: string
  /** Pulsante di conferma in rosso (eliminazioni). */
  pericolo?: boolean
}

export interface CampoTesto {
  etichetta: string
  valore?: string
  obbligatorio?: boolean
  tipo?: 'text' | 'password' | 'url' | 'number'
  aiuto?: string
  segnaposto?: string
  /** Tastiera numerica sul telefono (coordinate, quantità). */
  decimale?: boolean
}

export interface OpzioniTesto {
  titolo: string
  testo?: ReactNode
  campi: CampoTesto[]
  conferma?: string
  /** Controllo dei valori (già senza spazi ai lati): il messaggio d'errore, o null se vanno bene. Il dialogo resta aperto. */
  valida?: (valori: string[]) => string | null
}

interface ValoreDialoghi {
  conferma: (o: OpzioniConferma) => Promise<boolean>
  /** Valori dei campi, oppure null se annullato. */
  chiediTesto: (o: OpzioniTesto) => Promise<string[] | null>
  avvisa: (testo: string) => void
}

const Contesto = createContext<ValoreDialoghi | null>(null)

type Aperto =
  | { tipo: 'conferma'; o: OpzioniConferma; risolvi: (v: boolean) => void }
  | { tipo: 'testo'; o: OpzioniTesto; risolvi: (v: string[] | null) => void }

export function DialoghiProvider({ children }: { children: ReactNode }) {
  // [aperto] resta anche durante l'animazione di chiusura, così il testo
  // non sparisce mentre il dialogo svanisce; [visibile] dice se è aperto.
  const [aperto, setAperto] = useState<Aperto | null>(null)
  const [visibile, setVisibile] = useState(false)
  /** Il dialogo che aspetta una risposta, null dopo la risposta. */
  const inAttesa = useRef<Aperto | null>(null)
  const [valori, setValori] = useState<string[]>([])
  const [avviso, setAvviso] = useState<{ testo: string; chiave: number } | null>(null)
  const chiave = useRef(0)

  const mostra = useCallback((a: Aperto) => {
    // Un dialogo aperto sopra un altro: quello di prima risponde "annullato".
    // Prima restava in attesa per sempre, e chi l'aveva aperto si bloccava.
    const prima = inAttesa.current
    if (prima?.tipo === 'conferma') prima.risolvi(false)
    else if (prima?.tipo === 'testo') prima.risolvi(null)
    inAttesa.current = a
    setAperto(a)
    setVisibile(true)
  }, [])
  const conferma = useCallback((o: OpzioniConferma) => new Promise<boolean>((risolvi) => mostra({ tipo: 'conferma', o, risolvi })), [mostra])
  const chiediTesto = useCallback(
    (o: OpzioniTesto) =>
      new Promise<string[] | null>((risolvi) => {
        setValori(o.campi.map((c) => c.valore ?? ''))
        mostra({ tipo: 'testo', o, risolvi })
      }),
    [mostra],
  )
  const avvisa = useCallback((testo: string) => setAvviso({ testo, chiave: ++chiave.current }), [])
  const valore = useMemo(() => ({ conferma, chiediTesto, avvisa }), [conferma, chiediTesto, avvisa])

  function chiudi(esito: boolean) {
    const a = inAttesa.current
    // Già risposto (doppio tocco su OK): niente seconda risposta.
    if (!a) return
    inAttesa.current = null
    if (a.tipo === 'conferma') a.risolvi(esito)
    else a.risolvi(esito ? valori.map((v) => v.trim()) : null)
    setVisibile(false)
  }

  const obbligatoriPieni =
    aperto?.tipo !== 'testo' || aperto.o.campi.every((c, i) => !c.obbligatorio || (valori[i] ?? '').trim() !== '')
  const erroreValori = aperto?.tipo === 'testo' && obbligatoriPieni ? (aperto.o.valida?.(valori.map((v) => v.trim())) ?? null) : null
  const testoValido = obbligatoriPieni && erroreValori === null

  return (
    <Contesto.Provider value={valore}>
      {children}
      <Dialog
        open={visibile}
        onClose={() => chiudi(false)}
        fullWidth
        maxWidth="xs"
        // Finita l'animazione si toglie il contenuto, se intanto non se n'è aperto un altro.
        slotProps={{ transition: { onExited: () => inAttesa.current === null && setAperto(null) } }}
      >
        {aperto && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (testoValido) chiudi(true)
            }}
          >
            <DialogTitle>{aperto.o.titolo}</DialogTitle>
            <DialogContent>
              {aperto.o.testo &&
                (typeof aperto.o.testo === 'string' ? (
                  <DialogContentText sx={{ whiteSpace: 'pre-line' }}>{aperto.o.testo}</DialogContentText>
                ) : (
                  aperto.o.testo
                ))}
              {aperto.tipo === 'testo' && (
                <Stack spacing={2} sx={{ mt: 1 }}>
                  {aperto.o.campi.map((c, i) => (
                    <TextField
                      key={c.etichetta}
                      label={c.etichetta}
                      type={c.tipo ?? 'text'}
                      value={valori[i] ?? ''}
                      helperText={c.aiuto}
                      placeholder={c.segnaposto}
                      slotProps={{
                        inputLabel: c.segnaposto ? { shrink: true } : undefined,
                        htmlInput: c.decimale ? { inputMode: 'decimal' } : undefined,
                      }}
                      autoFocus={i === 0}
                      onChange={(e) => setValori((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                  ))}
                  {erroreValori && (
                    <Typography color="error" sx={{ fontSize: 13 }}>
                      {erroreValori}
                    </Typography>
                  )}
                </Stack>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => chiudi(false)}>{aperto.tipo === 'conferma' ? (aperto.o.annulla ?? 'Annulla') : 'Annulla'}</Button>
              <Button
                type="submit"
                disabled={!testoValido}
                color={aperto.tipo === 'conferma' && aperto.o.pericolo ? 'error' : 'primary'}
              >
                {aperto.o.conferma ?? (aperto.tipo === 'conferma' ? 'OK' : 'Salva')}
              </Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
      <Snackbar
        key={avviso?.chiave}
        open={avviso !== null}
        message={avviso?.testo}
        autoHideDuration={4000}
        onClose={(_, motivo) => motivo !== 'clickaway' && setAvviso(null)}
        // Sopra la barra delle schede.
        sx={{ bottom: { xs: 'calc(72px + env(safe-area-inset-bottom))' } }}
      />
    </Contesto.Provider>
  )
}

export function useDialoghi(): ValoreDialoghi {
  const v = useContext(Contesto)
  if (!v) throw new Error('useDialoghi fuori da DialoghiProvider')
  return v
}

/** Messaggio di un errore qualunque, per gli avvisi. */
export const messaggio = (e: unknown) => (e instanceof Error ? e.message : String(e))

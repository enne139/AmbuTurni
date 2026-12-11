import Add from '@mui/icons-material/Add'
import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import Clear from '@mui/icons-material/Clear'
import Delete from '@mui/icons-material/Delete'
import Download from '@mui/icons-material/Download'
import Edit from '@mui/icons-material/Edit'
import EventNote from '@mui/icons-material/EventNote'
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp'
import Search from '@mui/icons-material/Search'
import UploadFile from '@mui/icons-material/UploadFile'
import {
  Box,
  ButtonBase,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { useDati } from '../../dati/DatiContext'
import { coloreDaHex, COLORI } from '../../tema'

// Sezione delle Anagrafiche: elenco con ricerca, ordinamento, conteggi
// d'uso e azioni su ogni voce (rinomina, colore, unisci, elimina).

type Ordinamento = 'nome' | 'numero' | null

interface PropsSezione<T> {
  titolo: string
  icona: ReactNode
  voci: T[]
  etichetta: (v: T) => string
  secondaria?: (v: T) => string | null
  colore?: (v: T) => string | null
  conteggio?: (v: T) => number
  spiegaConteggio?: string
  onAggiungi: () => void
  onModifica: (v: T) => void
  onElimina?: (v: T) => Promise<unknown>
  /** Perché la voce non si può eliminare (vincolo di chiave esterna). */
  vincolo?: string
  onVedi?: (v: T) => void
  onSposta?: (da: number, a: number) => Promise<void>
  onEsporta?: () => Promise<void>
  onImporta?: () => Promise<void>
}

/**
 * Sezione chiusa di default (le liste possono essere lunghe): intestazione
 * con conteggio e +, ricerca, ordinamento e una riga per voce.
 */
export function SezioneAnag<T extends { id: string }>(p: PropsSezione<T>) {
  const { conferma, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const [aperta, setAperta] = useState(false)
  const [ricerca, setRicerca] = useState('')
  const [ordinamento, setOrdinamento] = useState<Ordinamento>(null)
  const [discendente, setDiscendente] = useState(false)
  // Niente doppio import in parallelo mentre si sceglie il file.
  const [occupata, setOccupata] = useState(false)

  // Tre stati per campo: crescente, decrescente, ordine naturale. Così
  // l'ordine manuale delle tipologie resta sempre raggiungibile.
  function cambiaOrdinamento(campo: Exclude<Ordinamento, null>) {
    if (ordinamento !== campo) {
      setOrdinamento(campo)
      setDiscendente(false)
    } else if (!discendente) setDiscendente(true)
    else {
      setOrdinamento(null)
      setDiscendente(false)
    }
  }

  const q = ricerca.trim().toLowerCase()
  let filtrate = q
    ? p.voci.filter((v) => p.etichetta(v).toLowerCase().includes(q) || (p.secondaria?.(v) ?? '').toLowerCase().includes(q))
    : [...p.voci]
  if (ordinamento === 'nome') filtrate.sort((a, b) => p.etichetta(a).toLowerCase().localeCompare(p.etichetta(b).toLowerCase()))
  else if (ordinamento === 'numero' && p.conteggio) filtrate.sort((a, b) => p.conteggio!(a) - p.conteggio!(b))
  if (ordinamento && discendente) filtrate = filtrate.reverse()
  // Le frecce hanno senso solo nell'ordine naturale e senza filtro.
  const frecce = p.onSposta && !q && ordinamento === null

  async function elimina(v: T) {
    const nome = p.etichetta(v)
    const ok = await conferma({
      titolo: 'Elimina',
      testo: `Eliminare "${nome}"? L'operazione non è reversibile.`,
      conferma: 'Elimina',
      pericolo: true,
    })
    if (!ok || !p.onElimina) return
    try {
      await p.onElimina(v)
      datiCambiati()
    } catch (e) {
      avvisa(
        messaggio(e).includes('FOREIGN KEY')
          ? `Impossibile eliminare "${nome}": ${p.vincolo ?? 'è ancora usata da altri dati.'}`
          : `Errore durante l'eliminazione: ${messaggio(e)}`,
      )
    }
  }

  async function operazione(f?: () => Promise<void>) {
    if (!f || occupata) return
    setOccupata(true)
    try {
      await f()
    } finally {
      setOccupata(false)
    }
  }

  const fermaClic = (f: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    f()
  }

  return (
    <Box>
      <ButtonBase
        component="div"
        onClick={() => {
          setAperta(!aperta)
          if (aperta) setRicerca('')
        }}
        sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1, pl: 2, pr: 1, py: 1, justifyContent: 'flex-start' }}
      >
        <Box sx={{ color: 'primary.main', display: 'flex', '& svg': { fontSize: 18 } }}>{p.icona}</Box>
        <Typography color="primary" sx={{ flexGrow: 1, fontWeight: 600, fontSize: 14 }}>
          {p.titolo}
        </Typography>
        <Box
          sx={{
            px: 0.875,
            py: 0.25,
            borderRadius: '10px',
            fontSize: 12,
            fontWeight: 600,
            color: 'primary.main',
            bgcolor: alpha(COLORI.primario, 0.15),
          }}
        >
          {p.voci.length}
        </Box>
        {(p.onEsporta || p.onImporta) &&
          (occupata ? (
            <CircularProgress size={16} sx={{ mx: 1.5 }} />
          ) : (
            <>
              {p.onEsporta && (
                <Tooltip title="Esporta">
                  <IconButton size="small" onClick={fermaClic(() => void operazione(p.onEsporta))}>
                    <UploadFile sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              )}
              {p.onImporta && (
                <Tooltip title="Importa">
                  <IconButton size="small" onClick={fermaClic(() => void operazione(p.onImporta))}>
                    <Download sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              )}
            </>
          ))}
        <Tooltip title="Aggiungi">
          <IconButton size="small" onClick={fermaClic(p.onAggiungi)}>
            <Add sx={{ fontSize: 20 }} />
          </IconButton>
        </Tooltip>
        <Box sx={{ color: 'text.disabled', display: 'flex' }}>{aperta ? <KeyboardArrowUp /> : <KeyboardArrowDown />}</Box>
      </ButtonBase>
      {aperta && (
        <Box sx={{ pb: 0.5 }}>
          <Box sx={{ px: 2, pb: 1 }}>
            <TextField
              size="small"
              placeholder={`Cerca in ${p.titolo.toLowerCase()}...`}
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: ricerca ? (
                    <IconButton size="small" onClick={() => setRicerca('')} aria-label="Cancella">
                      <Clear sx={{ fontSize: 16 }} />
                    </IconButton>
                  ) : undefined,
                },
              }}
            />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, pb: 1 }}>
            <Typography color="text.disabled" sx={{ fontSize: 12 }}>
              Ordina per
            </Typography>
            <ChipOrdinamento etichetta="Nome" attivo={ordinamento === 'nome'} discendente={discendente} onClick={() => cambiaOrdinamento('nome')} />
            {p.conteggio && (
              <ChipOrdinamento
                etichetta="Numero"
                attivo={ordinamento === 'numero'}
                discendente={discendente}
                onClick={() => cambiaOrdinamento('numero')}
              />
            )}
          </Box>
          {filtrate.length === 0 ? (
            <Typography color="text.disabled" sx={{ px: 2, pb: 1.5, fontSize: 13 }}>
              {q ? `Nessun risultato per "${ricerca}"` : 'Nessun elemento'}
            </Typography>
          ) : (
            filtrate.map((v, i) => {
              const pallino = p.colore ? coloreDaHex(p.colore(v)) : undefined
              const sec = p.secondaria?.(v)
              return (
                <Box key={v.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pl: 2, pr: 1, py: 0.5, minHeight: 48 }}>
                  {p.colore && (
                    <Box sx={{ width: 14, height: 14, borderRadius: '50%', flexShrink: 0, bgcolor: pallino ?? 'transparent' }} />
                  )}
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14 }} noWrap>
                      {p.etichetta(v)}
                    </Typography>
                    {sec && (
                      <Typography color="text.secondary" sx={{ fontSize: 12 }} noWrap>
                        {sec}
                      </Typography>
                    )}
                  </Box>
                  {p.conteggio && (
                    <Tooltip title={p.spiegaConteggio ?? 'Numero di utilizzi'}>
                      <Box
                        sx={(t) => ({
                          px: 0.75,
                          py: 0.375,
                          borderRadius: '8px',
                          fontSize: 11,
                          fontWeight: 600,
                          color: 'text.secondary',
                          bgcolor: alpha(t.palette.text.primary, 0.08),
                        })}
                      >
                        {p.conteggio(v)}
                      </Box>
                    </Tooltip>
                  )}
                  {frecce && (
                    <>
                      <IconButton size="small" disabled={i === 0} onClick={() => void p.onSposta!(i, i - 1)} aria-label="Sposta su">
                        <ArrowUpward sx={{ fontSize: 16 }} />
                      </IconButton>
                      <IconButton
                        size="small"
                        disabled={i === filtrate.length - 1}
                        onClick={() => void p.onSposta!(i, i + 1)}
                        aria-label="Sposta giù"
                      >
                        <ArrowDownward sx={{ fontSize: 16 }} />
                      </IconButton>
                    </>
                  )}
                  {p.onVedi && (
                    <Tooltip title="Vedi turni">
                      <IconButton size="small" onClick={() => p.onVedi!(v)}>
                        <EventNote sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                  <IconButton size="small" onClick={() => p.onModifica(v)} aria-label="Modifica">
                    <Edit sx={{ fontSize: 18 }} />
                  </IconButton>
                  {p.onElimina && (
                    <IconButton size="small" color="primary" onClick={() => void elimina(v)} aria-label="Elimina">
                      <Delete sx={{ fontSize: 18 }} />
                    </IconButton>
                  )}
                </Box>
              )
            })
          )}
        </Box>
      )}
    </Box>
  )
}

function ChipOrdinamento(p: { etichetta: string; attivo: boolean; discendente: boolean; onClick: () => void }) {
  return (
    <ButtonBase
      onClick={p.onClick}
      sx={(t) => ({
        px: 1,
        py: 0.5,
        borderRadius: '8px',
        fontSize: 12,
        gap: 0.25,
        fontWeight: p.attivo ? 600 : 400,
        color: p.attivo ? 'primary.main' : 'text.secondary',
        bgcolor: p.attivo ? alpha(COLORI.primario, 0.15) : alpha(t.palette.text.primary, 0.05),
        border: `1px solid ${p.attivo ? alpha(COLORI.primario, 0.5) : alpha(t.palette.text.primary, 0.24)}`,
      })}
    >
      {p.etichetta}
      {p.attivo && (p.discendente ? <ArrowDownward sx={{ fontSize: 12 }} /> : <ArrowUpward sx={{ fontSize: 12 }} />)}
    </ButtonBase>
  )
}

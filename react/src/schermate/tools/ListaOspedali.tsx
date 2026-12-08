import Clear from '@mui/icons-material/Clear'
import CloudDownloadOutlined from '@mui/icons-material/CloudDownloadOutlined'
import Directions from '@mui/icons-material/Directions'
import MapOutlined from '@mui/icons-material/MapOutlined'
import NavigationOutlined from '@mui/icons-material/NavigationOutlined'
import Search from '@mui/icons-material/Search'
import ViewList from '@mui/icons-material/ViewList'
import {
  Box,
  Button,
  Card,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Pagina } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useDati } from '../../dati/DatiContext'
import { upsertOspedali } from '../../dati/helpers'
import type { Ospedale } from '../../dati/modelli'
import { useRicordato } from '../../stato/ricordato'
import { Backend, messaggioErroreBackend } from '../../utils/backend'
import { leggiBool, PREF, scriviPref } from '../../utils/prefs'

// Tool "Lista ospedali" (lista_ospedali_screen.dart): cerca negli ospedali
// in anagrafica, apre il navigatore, mostra la mappa e scarica gli ospedali
// dal backend. Sola consultazione: si modificano in Anagrafiche.

const MappaOspedali = lazy(() => import('./MappaOspedali'))

type App = 'google' | 'waze'

/**
 * Link universali https: aprono l'app se c'è, altrimenti il sito. Con le
 * coordinate (più precise) se ci sono, altrimenti nome, via e città.
 */
function naviga(o: Ospedale, app: App) {
  const ricerca = [o.nome, o.via, o.citta].filter((s): s is string => !!s).join(', ')
  const coordinate = o.lat !== null && o.lng !== null ? `${o.lat},${o.lng}` : null
  const url =
    app === 'google'
      ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: coordinate ?? ricerca })}`
      : `https://waze.com/ul?${new URLSearchParams(coordinate ? { ll: coordinate, navigate: 'yes' } : { q: ricerca, navigate: 'yes' })}`
  window.open(url, '_blank', 'noopener')
}

const indirizzo = (o: Ospedale) => [o.via, o.citta].filter((s): s is string => !!s).join(', ')

const SENZA_REGIONE = 'Senza regione'

export default function ListaOspedali() {
  const anag = useAnagrafiche()
  const { datiCambiati } = useDati()
  const { avvisa } = useDialoghi()
  const [ricerca, setRicerca] = useRicordato('ospedali.ricerca', '')
  const [mappa, setMappa] = useState(() => leggiBool(PREF.listaOspedaliVistaMappa) ?? false)
  const [scaricando, setScaricando] = useState(false)
  const [sceltaLuogo, setSceltaLuogo] = useState(false)
  const [sulMarker, setSulMarker] = useState<Ospedale | null>(null)

  const q = ricerca.trim().toLowerCase()
  const filtrati = anag.ospedali
    .filter((o) => !q || [o.nome, o.citta, o.via, o.regione].some((s) => (s ?? '').toLowerCase().includes(q)))
    .sort((a, b) => a.nome.toLowerCase().localeCompare(b.nome.toLowerCase()))

  async function scarica(tipo: 'citta' | 'regione', luogo: string) {
    setScaricando(true)
    try {
      const righe = await new Backend().getOspedali(tipo === 'citta' ? { citta: luogo } : { regione: luogo })
      const esito = await upsertOspedali(db, righe)
      datiCambiati()
      const scartati = esito.scartati ? ` (${esito.scartati} scartati)` : ''
      avvisa(`${esito.creati} nuovi, ${esito.aggiornati} aggiornati per "${luogo}".${scartati}`)
    } catch (e) {
      avvisa(messaggioErroreBackend(e))
    } finally {
      setScaricando(false)
    }
  }

  return (
    <Pagina
      titolo="Lista ospedali"
      indietro="/tools"
      piena
      azioni={
        <>
          {scaricando ? (
            <CircularProgress size={20} sx={{ mx: 1.5 }} />
          ) : (
            <Tooltip title="Scarica ospedali per città o regione">
              <IconButton onClick={() => setSceltaLuogo(true)}>
                <CloudDownloadOutlined />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title={mappa ? 'Vista elenco' : 'Vista mappa'}>
            <IconButton
              onClick={() => {
                setMappa(!mappa)
                scriviPref(PREF.listaOspedaliVistaMappa, !mappa)
              }}
            >
              {mappa ? <ViewList /> : <MapOutlined />}
            </IconButton>
          </Tooltip>
        </>
      }
    >
      <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
        <TextField
          placeholder="Cerca per nome, via, città o regione..."
          value={ricerca}
          onChange={(e) => setRicerca(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
              endAdornment: ricerca ? (
                <IconButton onClick={() => setRicerca('')} aria-label="Cancella">
                  <Clear />
                </IconButton>
              ) : undefined,
            },
          }}
        />
      </Box>
      {mappa ? (
        filtrati.some((o) => o.lat !== null && o.lng !== null) ? (
          <Suspense fallback={<Caricamento />}>
            <MappaOspedali ospedali={filtrati} onScelto={setSulMarker} />
          </Suspense>
        ) : (
          <Typography color="text.secondary" sx={{ textAlign: 'center', p: 4, whiteSpace: 'pre-line' }}>
            {
              'Nessun ospedale ha ancora una posizione sulla mappa.\nLe coordinate si calcolano da sole quando salvi un indirizzo in Anagrafiche → Ospedali.'
            }
          </Typography>
        )
      ) : (
        <Elenco ospedali={filtrati} cercando={q !== ''} />
      )}
      {sceltaLuogo && (
        <DialogoLuogo
          chiudi={(scelta) => {
            setSceltaLuogo(false)
            if (scelta) void scarica(scelta.tipo, scelta.luogo)
          }}
        />
      )}
      <Drawer anchor="bottom" open={sulMarker !== null} onClose={() => setSulMarker(null)}>
        {sulMarker && (
          <Box sx={{ p: 2.5, pb: 'calc(12px + env(safe-area-inset-bottom))' }}>
            <Typography sx={{ fontSize: 18, fontWeight: 700 }}>{sulMarker.nome}</Typography>
            {indirizzo(sulMarker) && (
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                {indirizzo(sulMarker)}
              </Typography>
            )}
            <Box sx={{ display: 'flex', gap: 1.5, mt: 2 }}>
              <Button
                fullWidth
                variant="contained"
                startIcon={<Directions />}
                onClick={() => {
                  naviga(sulMarker, 'google')
                  setSulMarker(null)
                }}
              >
                Google Maps
              </Button>
              <Button
                fullWidth
                variant="contained"
                startIcon={<NavigationOutlined />}
                onClick={() => {
                  naviga(sulMarker, 'waze')
                  setSulMarker(null)
                }}
              >
                Waze
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>
    </Pagina>
  )
}

/** Elenco raggruppato per regione, alfabetico, con "Senza regione" in fondo. */
function Elenco({ ospedali, cercando }: { ospedali: Ospedale[]; cercando: boolean }) {
  if (ospedali.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ textAlign: 'center', p: 4, whiteSpace: 'pre-line' }}>
        {cercando ? 'Nessun ospedale trovato.' : 'Nessun ospedale in anagrafica.\nSi aggiungono da Anagrafiche → Ospedali.'}
      </Typography>
    )
  }
  const gruppi = new Map<string, Ospedale[]>()
  for (const o of ospedali) {
    const r = o.regione || SENZA_REGIONE
    const lista = gruppi.get(r)
    if (lista) lista.push(o)
    else gruppi.set(r, [o])
  }
  const regioni = [...gruppi.keys()].sort((a, b) =>
    a === SENZA_REGIONE ? 1 : b === SENZA_REGIONE ? -1 : a.toLowerCase().localeCompare(b.toLowerCase()),
  )
  return (
    <Box sx={{ px: 2, pb: 2 }}>
      {regioni.map((r) => (
        <Box key={r}>
          <Typography color="primary" sx={{ fontWeight: 600, fontSize: 13, px: 0.5, pt: 2, pb: 0.5 }}>
            {r} ({gruppi.get(r)?.length})
          </Typography>
          {gruppi.get(r)?.map((o) => <CardOspedale key={o.id} ospedale={o} />)}
        </Box>
      ))}
    </Box>
  )
}

function CardOspedale({ ospedale: o }: { ospedale: Ospedale }) {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const dove = indirizzo(o)
  const scegli = (app: App) => {
    setMenu(null)
    naviga(o, app)
  }
  return (
    <Card sx={{ mb: 1, display: 'flex', alignItems: 'center', pl: 2, pr: 0.5, py: 1 }}>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600 }}>{o.nome}</Typography>
        <Typography sx={{ fontSize: 14, color: dove ? 'text.secondary' : 'text.disabled' }}>{dove || 'Nessun indirizzo salvato'}</Typography>
      </Box>
      <Tooltip title="Naviga">
        <IconButton color="primary" onClick={(e) => setMenu(e.currentTarget)}>
          <Directions />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => scegli('google')}>Google Maps</MenuItem>
        <MenuItem onClick={() => scegli('waze')}>Waze</MenuItem>
      </Menu>
    </Card>
  )
}

type Tipo = 'citta' | 'regione'

/**
 * Sceglie città o regione tra quelle che hanno ospedali sul backend. Se
 * l'elenco non arriva si può scrivere il nome a mano: il download degli
 * ospedali potrebbe funzionare lo stesso.
 */
function DialogoLuogo({ chiudi }: { chiudi: (scelta: { tipo: Tipo; luogo: string } | null) => void }) {
  const [tipo, setTipo] = useState<Tipo>('citta')
  const [testo, setTesto] = useState('')
  const [luoghi, setLuoghi] = useState<string[] | null | 'caricamento'>('caricamento')
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    let attivo = true
    setLuoghi('caricamento')
    setErrore(null)
    const backend = new Backend()
    ;(tipo === 'citta' ? backend.getCitta() : backend.getRegioni()).then(
      (lista) => attivo && setLuoghi(lista),
      (e: unknown) => {
        if (!attivo) return
        setLuoghi(null)
        setErrore(messaggioErroreBackend(e))
      },
    )
    return () => {
      attivo = false
    }
  }, [tipo])

  const etichetta = tipo === 'citta' ? 'città' : 'regione'
  const q = testo.trim().toLowerCase()
  let contenuto
  if (luoghi === 'caricamento') contenuto = <Caricamento />
  else if (luoghi === null) {
    contenuto = (
      <>
        <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1.5 }}>
          Elenco non disponibile ({errore ?? 'errore sconosciuto'}). Puoi comunque digitare una {etichetta}.
        </Typography>
        <TextField autoFocus label={tipo === 'citta' ? 'Città' : 'Regione'} value={testo} onChange={(e) => setTesto(e.target.value)} />
      </>
    )
  } else if (luoghi.length === 0) {
    contenuto = (
      <Typography color="text.secondary" sx={{ py: 2 }}>
        Il server non ha ancora nessun ospedale.
      </Typography>
    )
  } else {
    const filtrati = luoghi.filter((l) => !q || l.toLowerCase().includes(q))
    contenuto = (
      <>
        <TextField
          autoFocus
          placeholder={`Cerca ${etichetta}...`}
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            },
          }}
        />
        <List sx={{ height: 280, overflowY: 'auto', mt: 1 }}>
          {filtrati.length === 0 ? (
            <Typography color="text.disabled" sx={{ textAlign: 'center', pt: 4 }}>
              Nessun risultato.
            </Typography>
          ) : (
            filtrati.map((l) => (
              <ListItemButton key={l} onClick={() => chiudi({ tipo, luogo: l })}>
                <ListItemText primary={l} />
              </ListItemButton>
            ))
          )}
        </List>
      </>
    )
  }
  return (
    <Dialog open onClose={() => chiudi(null)} fullWidth maxWidth="xs">
      <DialogTitle>Scarica ospedali</DialogTitle>
      <DialogContent>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={tipo}
          onChange={(_, v: Tipo | null) => {
            if (v) {
              setTipo(v)
              setTesto('')
            }
          }}
          sx={{ mb: 1.5 }}
        >
          <ToggleButton value="citta">Per città</ToggleButton>
          <ToggleButton value="regione">Per regione</ToggleButton>
        </ToggleButtonGroup>
        {contenuto}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => chiudi(null)}>Annulla</Button>
        {/* Con l'elenco si sceglie toccando la voce: il pulsante serve solo a mano. */}
        {luoghi === null && (
          <Button disabled={!testo.trim()} onClick={() => chiudi({ tipo, luogo: testo.trim() })}>
            Scarica
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}


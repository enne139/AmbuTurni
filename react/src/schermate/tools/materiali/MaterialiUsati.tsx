import AddCircleOutline from '@mui/icons-material/AddCircleOutlined'
import AirportShuttleOutlined from '@mui/icons-material/AirportShuttleOutlined'
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlined'
import CloudOffOutlined from '@mui/icons-material/CloudOffOutlined'
import DoneAll from '@mui/icons-material/DoneAll'
import EditNote from '@mui/icons-material/EditNote'
import EditOutlined from '@mui/icons-material/EditOutlined'
import GroupsOutlined from '@mui/icons-material/GroupsOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import LockOutlined from '@mui/icons-material/LockOutlined'
import Add from '@mui/icons-material/Add'
import Refresh from '@mui/icons-material/Refresh'
import RemoveCircleOutline from '@mui/icons-material/RemoveCircleOutlined'
import { Box, Button, Card, IconButton, LinearProgress, MenuItem, Select, Switch, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useDialoghi } from '../../../componenti/Dialoghi'
import { Caricamento, Pagina } from '../../../componenti/Pagina'
import { ScorriPerEliminare } from '../../../componenti/ScorriPerEliminare'
import { db } from '../../../db/client'
import { useCaricamento, useDati } from '../../../dati/DatiContext'
import {
  deleteMaterialeUsato,
  getMaterialiUsati,
  segnaMaterialiRipristinati,
  upsertMateriali,
  variaQuantitaMaterialeUsato,
} from '../../../dati/helpers'
import { etichettaQuantita, type MaterialeUsato } from '../../../dati/modelli'
import { useStatoApp } from '../../../stato/StatoApp'
import { COLORI } from '../../../tema'
import { Backend, messaggioErroreBackend, NonAutorizzato, NonTrovato, nomeMezzoValido, type MaterialeCondiviso } from '../../../utils/backend'
import { leggiBool, leggiListaStringhe, leggiStringa, PREF, scriviPref } from '../../../utils/prefs'

// Tool "Materiali usati" (materiali_usati_screen.dart): UNA lista coi
// materiali locali e quelli condivisi sul backend, mescolati per data, così
// chi ricarica il mezzo vede tutto in un posto. In alto il MEZZO (filtra e
// precompila i nuovi) e CONDIVIDI, che decide solo dove finisce il prossimo
// materiale aggiunto, non cosa si vede. I condivisi richiedono l'accesso.

type Voce = { tipo: 'locale'; m: MaterialeUsato; data: number } | { tipo: 'condiviso'; m: MaterialeCondiviso; data: number }

/** Mezzi in cache (per avere il selettore anche offline). */
export const mezziInCache = () => leggiListaStringhe(PREF.mezziCache)?.filter(nomeMezzoValido) ?? []

/**
 * Catalogo materiali e mezzi dal backend. Prova tutte e due anche se una
 * fallisce, poi lancia il primo errore.
 */
async function sincronizza(): Promise<string[]> {
  const backend = new Backend()
  let errore: unknown = null
  let mezzi = mezziInCache()
  try {
    await upsertMateriali(db, await backend.getMateriali())
  } catch (e) {
    errore = e
  }
  try {
    mezzi = await backend.getMezzi()
    scriviPref(PREF.mezziCache, mezzi)
  } catch (e) {
    errore ??= e
  }
  if (errore) throw errore
  return mezzi
}

const formatoQuando = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export default function MaterialiUsati() {
  const navigate = useNavigate()
  const { datiCambiati } = useDati()
  const { conferma, avvisa } = useDialoghi()
  const { account, logout } = useStatoApp()
  const token = account.token && !account.deveCambiarePassword ? account.token : null

  const locali = useCaricamento(() => getMaterialiUsati(db))
  const [mezzi, setMezzi] = useState(mezziInCache)
  const [mezzo, setMezzoStato] = useState<string | null>(() => {
    const m = leggiStringa(PREF.materialiMezzo)
    return m && nomeMezzoValido(m) ? m : null
  })
  // Preferenza dell'interruttore; vale solo con l'accesso fatto.
  const [condividi, setCondividiStato] = useState(() => leggiBool(PREF.materialiCondivisi) ?? false)
  const [condivisi, setCondivisi] = useState<MaterialeCondiviso[]>([])
  const [caricandoCondivisi, setCaricandoCondivisi] = useState(false)
  const [erroreCondivisi, setErroreCondivisi] = useState<string | null>(null)
  // Con tocchi rapidi su +/- le risposte arrivano in ordine sparso: conta solo l'ultima.
  const sequenza = useRef(new Map<string, number>())
  // Numero dell'ultima lettura dei condivisi: una superata (Aggiorna due
  // volte, o un + toccato mentre si legge) non sovrascrive la lista.
  const letture = useRef(0)

  const setMezzo = useCallback((m: string | null) => {
    setMezzoStato(m)
    scriviPref(PREF.materialiMezzo, m)
  }, [])

  const caricaCondivisi = useCallback(
    async (t: string) => {
      const lettura = ++letture.current
      setCaricandoCondivisi(true)
      setErroreCondivisi(null)
      try {
        const lista = await new Backend().getMaterialiCondivisi(t)
        if (lettura === letture.current) setCondivisi(lista)
      } catch (e) {
        if (lettura !== letture.current) return
        if (e instanceof NonAutorizzato) logout()
        else setErroreCondivisi(messaggioErroreBackend(e))
      } finally {
        if (lettura === letture.current) setCaricandoCondivisi(false)
      }
    },
    [logout],
  )

  // Un accesso nuovo (o un altro account) ricarica i condivisi; un'uscita li toglie.
  useEffect(() => {
    if (token) void caricaCondivisi(token)
    else {
      setCondivisi([])
      setErroreCondivisi(null)
    }
  }, [token, caricaCondivisi])

  /** In silenzio all'apertura: offline il tool resta usabile coi dati locali. */
  const aggiornaCataloghi = useCallback(
    async (mostraErrore: boolean) => {
      try {
        const nuovi = await sincronizza()
        setMezzi(nuovi)
        // Mezzo scelto tolto dal backend: si torna a "tutti". Non con un elenco vuoto.
        if (mezzo && nuovi.length && !nuovi.includes(mezzo)) setMezzo(null)
      } catch (e) {
        if (mostraErrore) avvisa(`Catalogo non aggiornato: ${messaggioErroreBackend(e)}`)
      }
      datiCambiati()
    },
    [mezzo, setMezzo, avvisa, datiCambiati],
  )
  useEffect(() => {
    void aggiornaCataloghi(false)
    // Solo all'apertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Errori sui condivisi: 401 esce, 404 vuol dire già ripristinato da altri. */
  async function erroreSuCondiviso(e: unknown, t: string) {
    if (e instanceof NonAutorizzato) return logout()
    avvisa(e instanceof NonTrovato ? 'Già ripristinato da qualcun altro.' : messaggioErroreBackend(e))
    await caricaCondivisi(t)
  }

  const confermaRipristino = (nome: string, quantita: string) =>
    conferma({ titolo: 'Segna come ripristinato', testo: `"${nome}" (${quantita}) è stato ripristinato?`, conferma: 'Sì, ripristinato' })

  async function ripristinaCondiviso(m: MaterialeCondiviso, t: string, chiedi = true) {
    if (chiedi && !(await confermaRipristino(m.materiale, etichettaQuantita(m)))) return
    try {
      const eliminati = await new Backend().ripristinaMaterialiCondivisi(t, [m.id])
      if (eliminati === 0) avvisa('Era già stato ripristinato da qualcun altro.')
      await caricaCondivisi(t)
    } catch (e) {
      await erroreSuCondiviso(e, t)
    }
  }

  /** Il delta va al server, che somma anche i tocchi degli altri; la risposta sostituisce il valore ottimistico. */
  async function variaCondiviso(m: MaterialeCondiviso, delta: number, t: string) {
    if (m.quantita + delta < 1) return
    // Una lettura della lista partita prima ha la quantità vecchia: si scarta.
    letture.current++
    setCaricandoCondivisi(false)
    setCondivisi((l) => l.map((x) => (x.id === m.id ? { ...x, quantita: x.quantita + delta } : x)))
    const n = (sequenza.current.get(m.id) ?? 0) + 1
    sequenza.current.set(m.id, n)
    try {
      const nuovo = await new Backend().variaQuantitaMaterialeCondiviso(t, m.id, delta)
      if (sequenza.current.get(m.id) === n) setCondivisi((l) => l.map((x) => (x.id === m.id ? nuovo : x)))
    } catch (e) {
      await erroreSuCondiviso(e, t)
    }
  }

  const voci: Voce[] = [
    ...(locali.stato === 'pronto' ? locali.dati : [])
      .filter((m) => !mezzo || m.mezzo === mezzo)
      .map((m): Voce => ({ tipo: 'locale', m, data: m.created_at ? new Date(m.created_at).getTime() || 0 : 0 })),
    ...(token ? condivisi : [])
      .filter((m) => !mezzo || m.mezzo === mezzo)
      .map((m): Voce => ({ tipo: 'condiviso', m, data: m.createdAt?.getTime() ?? 0 })),
  ].sort((a, b) => b.data - a.data)

  /** Solo ciò che la lista mostra; per i condivisi gli id vanno al server, così una riga mai vista resta. */
  async function ripristinaTutto() {
    const idLocali = voci.filter((v) => v.tipo === 'locale').map((v) => v.m.id)
    const idCondivisi = voci.filter((v) => v.tipo === 'condiviso').map((v) => v.m.id)
    const suMezzo = mezzo ? ` del mezzo ${mezzo}` : ''
    const perTutti =
      idCondivisi.length === 0 ? '' : idCondivisi.length === 1 ? ' Quello condiviso sparisce per tutti.' : ` I ${idCondivisi.length} condivisi spariscono per tutti.`
    const ok = await conferma({
      titolo: 'Ripristina tutto',
      testo: `Segnare come ripristinati tutti i ${voci.length} materiali in lista${suMezzo}?${perTutti}`,
      conferma: 'Sì, ripristina tutto',
    })
    if (!ok) return
    try {
      await segnaMaterialiRipristinati(db, idLocali)
    } catch (e) {
      avvisa(`Errore: ${e instanceof Error ? e.message : String(e)}`)
      return
    } finally {
      datiCambiati()
    }
    if (idCondivisi.length && token) {
      try {
        await new Backend().ripristinaMaterialiCondivisi(token, idCondivisi)
        await caricaCondivisi(token)
      } catch (e) {
        await erroreSuCondiviso(e, token)
      }
    }
  }

  /** Accenderlo senza accesso apre prima il login: condividere "a vuoto" farebbe credere di condividere. */
  function setCondividi(v: boolean) {
    if (v && !token) {
      void navigate('/tools/materiali-usati/accesso', { state: { attivaCondividi: true } })
      return
    }
    setCondividiStato(v)
    scriviPref(PREF.materialiCondivisi, v)
  }

  const condividiAttivo = condividi && token !== null
  const dettagli = (posizione: string | null, mz: string | null, note: string | null) => {
    // Il mezzo solo con "tutti i mezzi": col filtro sarebbe uguale su ogni riga.
    const parti = [posizione, mezzo ? null : mz && `Mezzo ${mz}`, note].filter((s): s is string => !!s)
    return parti.length ? parti.join(' · ') : null
  }
  const vociMezzi = [...new Set([...mezzi, ...(mezzo ? [mezzo] : [])])].sort()

  const barra = (
    <Box sx={{ display: 'flex', alignItems: 'center', pl: 2, pr: 1, pb: 0.5, gap: 1 }}>
      <AirportShuttleOutlined sx={{ fontSize: 20, color: 'text.secondary' }} />
      <Select
        variant="standard"
        disableUnderline
        value={mezzo ?? ''}
        displayEmpty
        onChange={(e) => setMezzo(e.target.value || null)}
        sx={{ fontSize: 15 }}
        inputProps={{ 'aria-label': 'Mezzo' }}
      >
        <MenuItem value="">Tutti i mezzi</MenuItem>
        {vociMezzi.map((m) => (
          <MenuItem key={m} value={m}>
            Mezzo {m}
          </MenuItem>
        ))}
      </Select>
      <Box sx={{ flexGrow: 1 }} />
      <GroupsOutlined sx={{ fontSize: 20, color: condividiAttivo ? 'primary.main' : 'text.secondary' }} />
      <Typography id="etichetta-condividi" sx={{ color: condividiAttivo ? 'text.primary' : 'text.secondary' }}>
        Condividi
      </Typography>
      <Switch
        checked={condividiAttivo}
        onChange={(e) => setCondividi(e.target.checked)}
        slotProps={{ input: { 'aria-labelledby': 'etichetta-condividi' } }}
      />
    </Box>
  )

  return (
    <Pagina
      titolo="Materiali usati"
      indietro="/tools"
      sotto={barra}
      azioni={
        <>
          {/* Al posto del trascina-per-aggiornare di Flutter. */}
          <Tooltip title="Aggiorna">
            <IconButton
              onClick={() => {
                void aggiornaCataloghi(token === null)
                if (token) void caricaCondivisi(token)
              }}
            >
              <Refresh />
            </IconButton>
          </Tooltip>
          <Tooltip title="Gestisci materiali">
            <IconButton onClick={() => void navigate('/tools/materiali-usati/catalogo')}>
              <EditNote />
            </IconButton>
          </Tooltip>
          {voci.length > 0 && (
            <Tooltip title="Ripristina tutto">
              <IconButton onClick={() => void ripristinaTutto()}>
                <DoneAll />
              </IconButton>
            </Tooltip>
          )}
        </>
      }
      fab={{
        icona: <Add />,
        etichetta: condividiAttivo ? 'Condividi un materiale usato' : 'Segna un materiale usato',
        onClick: () =>
          void navigate(`/tools/materiali-usati/nuovo${condividiAttivo ? '?condiviso=1' : ''}`, { state: { mezzo } }),
      }}
    >
      {caricandoCondivisi && <LinearProgress sx={{ height: 2, mx: -2 }} />}
      {locali.stato === 'caricamento' ? (
        <Caricamento />
      ) : (
        <Box sx={{ pt: 1, pb: 10 }}>
          {!token && (
            <Avviso icona={<LockOutlined />} testo="Accedi per vedere anche i materiali condivisi da tutti e condividere i tuoi." azione="Accedi" onAzione={() => void navigate('/tools/materiali-usati/accesso')} />
          )}
          {token && erroreCondivisi && (
            <Avviso
              icona={<CloudOffOutlined />}
              testo={`Materiali condivisi non disponibili: ${erroreCondivisi}`}
              azione="Riprova"
              onAzione={() => void caricaCondivisi(token)}
            />
          )}
          {voci.length === 0 && !caricandoCondivisi && (
            <Box sx={{ textAlign: 'center', pt: '15vh' }}>
              <Inventory2Outlined sx={{ fontSize: 64, color: 'text.disabled' }} />
              <Typography color="text.secondary" sx={{ mt: 2 }}>
                {mezzo ? `Nessun materiale da ripristinare sul mezzo ${mezzo}` : 'Nessun materiale da ripristinare'}
              </Typography>
              <Typography color="text.disabled" sx={{ mt: 1, fontSize: 13 }}>
                Tocca + per segnarne uno usato
              </Typography>
            </Box>
          )}
          {voci.map((v) =>
            v.tipo === 'locale' ? (
              <CardMateriale
                key={`l-${v.m.id}`}
                nome={v.m.materiale_nome ?? '—'}
                quantita={etichettaQuantita(v.m)}
                dettagli={dettagli(v.m.posizione, v.m.mezzo, v.m.note)}
                puoDiminuire={v.m.quantita > 1}
                onVaria={async (d) => {
                  await variaQuantitaMaterialeUsato(db, v.m.id, d)
                  datiCambiati()
                }}
                onModifica={() => void navigate(`/tools/materiali-usati/${v.m.id}`)}
                onRipristina={async () => {
                  if (!(await confermaRipristino(v.m.materiale_nome ?? '—', etichettaQuantita(v.m)))) return
                  await deleteMaterialeUsato(db, v.m.id)
                  datiCambiati()
                }}
                onElimina={async () => {
                  await deleteMaterialeUsato(db, v.m.id)
                  datiCambiati()
                }}
              />
            ) : (
              <CardMateriale
                key={`c-${v.m.id}`}
                nome={v.m.materiale}
                quantita={etichettaQuantita(v.m)}
                dettagli={dettagli(v.m.posizione, v.m.mezzo, v.m.note)}
                condiviso
                autore={`${v.m.creatoDa ? `Condiviso da ${v.m.creatoDa}` : 'Condiviso'}${v.m.createdAt ? ` · ${formatoQuando(v.m.createdAt)}` : ''}`}
                puoDiminuire={v.m.quantita > 1}
                onVaria={(d) => token && variaCondiviso(v.m, d, token)}
                onModifica={() => void navigate(`/tools/materiali-usati/condivisi/${v.m.id}`, { state: { condiviso: v.m } })}
                onRipristina={() => token && ripristinaCondiviso(v.m, token)}
                onElimina={() => {
                  // Tolta subito: c'è la rete in mezzo. Un errore la fa ricomparire.
                  setCondivisi((l) => l.filter((x) => x.id !== v.m.id))
                  if (token) void ripristinaCondiviso(v.m, token, false)
                }}
              />
            ),
          )}
        </Box>
      )}
    </Pagina>
  )
}

/** Avviso in testa alla lista, non a schermo intero: i locali restano sotto. */
function Avviso(p: { icona: ReactNode; testo: string; azione: string; onAzione: () => void }) {
  return (
    <Card sx={{ mb: 1.25, display: 'flex', alignItems: 'center', gap: 1.5, pl: 1.75, pr: 0.75, py: 0.75 }}>
      <Box sx={{ color: 'text.secondary', display: 'flex', '& svg': { fontSize: 20 } }}>{p.icona}</Box>
      <Typography color="text.secondary" sx={{ flexGrow: 1, fontSize: 13 }}>
        {p.testo}
      </Typography>
      <Button onClick={p.onAzione}>{p.azione}</Button>
    </Card>
  )
}

function CardMateriale(p: {
  nome: string
  quantita: string
  dettagli: string | null
  condiviso?: boolean
  autore?: string
  puoDiminuire: boolean
  onVaria: (delta: number) => unknown
  onModifica: () => void
  onRipristina: () => unknown
  onElimina: () => unknown
}) {
  const { conferma } = useDialoghi()
  return (
    <ScorriPerEliminare
      conferma={() =>
        conferma({
          titolo: 'Elimina riga',
          testo: `Eliminare "${p.nome}" (${p.quantita})?${p.condiviso ? ' Sparisce per tutti.' : ''}`,
          conferma: 'Elimina',
          pericolo: true,
        })
      }
      onElimina={() => void p.onElimina()}
    >
      <Card sx={{ display: 'flex', alignItems: 'center', px: 0.5, py: 1 }}>
        <IconButton size="small" aria-label="Meno uno" disabled={!p.puoDiminuire} onClick={() => void p.onVaria(-1)} sx={{ color: 'text.disabled' }}>
          <RemoveCircleOutline sx={{ fontSize: 20 }} />
        </IconButton>
        {/* Quantità in evidenza, stesso stile del "#numero" delle card dei turni. */}
        <Box
          sx={{
            minWidth: 48,
            px: 1,
            py: 1,
            borderRadius: '8px',
            textAlign: 'center',
            color: 'primary.main',
            fontWeight: 700,
            fontSize: 16,
            bgcolor: alpha(COLORI.primario, 0.15),
            border: 1,
            borderColor: alpha(COLORI.primario, 0.4),
          }}
        >
          {p.quantita}
        </Box>
        <IconButton size="small" aria-label="Più uno" onClick={() => void p.onVaria(1)} sx={{ color: 'text.disabled' }}>
          <AddCircleOutline sx={{ fontSize: 20 }} />
        </IconButton>
        <Box sx={{ flexGrow: 1, minWidth: 0, ml: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {p.condiviso && <GroupsOutlined color="primary" sx={{ fontSize: 16 }} />}
            <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{p.nome}</Typography>
          </Box>
          {p.dettagli && <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>{p.dettagli}</Typography>}
          {p.autore && <Typography sx={{ color: 'text.disabled', fontSize: 11 }}>{p.autore}</Typography>}
        </Box>
        <Tooltip title="Modifica">
          <IconButton size="small" onClick={p.onModifica} sx={{ color: 'text.disabled' }}>
            <EditOutlined sx={{ fontSize: 20 }} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Segna come ripristinato">
          <IconButton onClick={() => void p.onRipristina()} sx={{ color: 'text.disabled' }}>
            <CheckCircleOutline />
          </IconButton>
        </Tooltip>
      </Card>
    </ScorriPerEliminare>
  )
}

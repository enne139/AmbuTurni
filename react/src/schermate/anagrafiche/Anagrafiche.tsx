import Add from '@mui/icons-material/Add'
import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import Business from '@mui/icons-material/Business'
import Check from '@mui/icons-material/Check'
import Clear from '@mui/icons-material/Clear'
import Delete from '@mui/icons-material/Delete'
import Download from '@mui/icons-material/Download'
import Edit from '@mui/icons-material/Edit'
import EventNote from '@mui/icons-material/EventNote'
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp'
import Label from '@mui/icons-material/Label'
import LocalHospital from '@mui/icons-material/LocalHospital'
import People from '@mui/icons-material/People'
import Search from '@mui/icons-material/Search'
import UploadFile from '@mui/icons-material/UploadFile'
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { esportaOspedali, importaOspedali } from '../../backup/ospedali'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Pagina } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useDati } from '../../dati/DatiContext'
import {
  aggiornaGeocodingOspedale,
  deleteAssociazione,
  deleteOspedale,
  deletePersona,
  saveAssociazione,
  saveOspedale,
  savePersona,
  saveTipologiaTurno,
  spostaTipologia,
} from '../../dati/helpers'
import { nomeCompleto, type Ospedale, type Persona } from '../../dati/modelli'
import { coloreDaHex, COLORI, PALETTE } from '../../tema'
import { salvaFile, scegliFile } from '../../utils/file'
import { geocodifica } from '../../utils/geocoding'

// Anagrafiche (anagrafiche_screen.dart): associazioni, persone, ospedali e
// tipologie turno. Ogni sezione è chiusa all'apertura e ha la sua ricerca.

type DialogoColore = {
  titolo: string
  nome: string
  colore: string | null
  salva: (nome: string, colore: string | null) => Promise<void>
}

export default function Anagrafiche() {
  const anag = useAnagrafiche()
  const navigate = useNavigate()
  const { datiCambiati } = useDati()
  const { conferma, chiediTesto, avvisa } = useDialoghi()
  const [dialogoColore, setDialogoColore] = useState<DialogoColore | null>(null)

  /** Salva e traduce l'errore di nome doppio in un messaggio chiaro. */
  async function prova(f: () => Promise<unknown>, doppio = 'Esiste già un elemento con questo nome.') {
    try {
      await f()
      datiCambiati()
      return true
    } catch (e) {
      avvisa(messaggio(e).includes('UNIQUE constraint failed') ? doppio : `Errore durante il salvataggio: ${messaggio(e)}`)
      return false
    }
  }

  async function dialogoPersona(p: Persona | null) {
    const v = await chiediTesto({
      titolo: p ? 'Modifica persona' : 'Nuova persona',
      campi: [
        { etichetta: 'Cognome', valore: p?.cognome, obbligatorio: true },
        { etichetta: 'Nome', valore: p?.nome, obbligatorio: true },
      ],
    })
    if (v) await prova(() => savePersona(db, v[0], v[1], p?.id ?? null))
  }

  async function dialogoOspedale(o: Ospedale | null) {
    // Coordinate e regione sempre vuote all'apertura, col valore attuale come
    // suggerimento: se fossero precompilate, cambiare solo l'indirizzo
    // sembrerebbe un inserimento a mano e il geocoding non ripartirebbe più.
    const v = await chiediTesto({
      titolo: o ? 'Modifica ospedale' : 'Nuovo ospedale',
      campi: [
        { etichetta: 'Nome', valore: o?.nome, obbligatorio: true },
        { etichetta: 'Via (opzionale)', valore: o?.via ?? '' },
        { etichetta: 'Città (opzionale)', valore: o?.citta ?? '' },
        { etichetta: 'Regione (opzionale)', segnaposto: o?.regione ?? undefined },
        { etichetta: 'Latitudine', segnaposto: o?.lat?.toString(), decimale: true },
        {
          etichetta: 'Longitudine',
          segnaposto: o?.lng?.toString(),
          decimale: true,
          aiuto: "Lascia vuoti per calcolarli automaticamente dall'indirizzo.",
        },
      ],
    })
    if (!v) return
    const [nome, via, citta, regione, latTesto, lngTesto] = v
    let id = ''
    const ok = await prova(async () => {
      id = await saveOspedale(db, { nome, via: via || null, citta: citta || null }, o?.id ?? null)
    }, 'Esiste già un ospedale con questo nome.')
    if (!ok) return
    // Coordinate e regione scritte a mano vincono sul geocoding, che allora
    // si salta del tutto. Virgola o punto vanno bene tutti e due.
    const numero = (t: string) => (t && Number.isFinite(Number(t.replace(',', '.'))) ? Number(t.replace(',', '.')) : null)
    const lat = numero(latTesto)
    const lng = numero(lngTesto)
    if (lat !== null || lng !== null || regione) {
      await aggiornaGeocodingOspedale(db, id, { lat, lng, regione: regione || null })
      datiCambiati()
    } else if (via && (!o || via !== (o.via ?? '') || (citta || null) !== o.citta)) {
      // In sottofondo e solo se l'indirizzo è nuovo o cambiato: non blocca
      // il salvataggio e non chiede a Nominatim a ogni ritocco del nome.
      void geocodifica([via, citta].filter(Boolean).join(', ')).then(async (c) => {
        if (!c) return
        await aggiornaGeocodingOspedale(db, id, c)
        datiCambiati()
      })
    }
  }

  async function esporta() {
    try {
      const { contenuto, nome } = await esportaOspedali(db)
      salvaFile(contenuto, nome)
      avvisa('Ospedali esportati.')
    } catch (e) {
      avvisa(`Errore export: ${messaggio(e)}`)
    }
  }

  async function importa() {
    const ok = await conferma({
      titolo: 'Importa ospedali',
      testo:
        'Aggiunge o aggiorna gli ospedali del file scelto (in base al nome). Il resto dei dati e gli ospedali non presenti nel file restano invariati.',
      conferma: 'Importa',
    })
    if (!ok) return
    const testo = await scegliFile()
    if (testo === null) {
      avvisa('Import annullato.')
      return
    }
    avvisa(await importaOspedali(db, testo))
    datiCambiati()
  }

  return (
    <Pagina titolo="Anagrafiche" indietro="/attivita" piena>
      <Box sx={{ py: 1, maxWidth: 760, width: '100%', mx: 'auto' }}>
        <SezioneAnag
          titolo="Associazioni"
          icona={<Business />}
          voci={anag.associazioni}
          etichetta={(a) => a.nome}
          colore={(a) => a.colore}
          conteggio={(a) => anag.conteggioAssociazioni.get(a.id) ?? 0}
          spiegaConteggio="Turni e assistenze registrati"
          onAggiungi={() =>
            setDialogoColore({
              titolo: 'Nuova associazione',
              nome: '',
              colore: null,
              salva: async (nome, colore) => void (await prova(() => saveAssociazione(db, nome, colore))),
            })
          }
          onModifica={(a) =>
            setDialogoColore({
              titolo: 'Modifica associazione',
              nome: a.nome,
              colore: a.colore,
              salva: async (nome, colore) => void (await prova(() => saveAssociazione(db, nome, colore, a.id))),
            })
          }
          onElimina={(a) => deleteAssociazione(db, a.id)}
          vincolo="è usata da turni o assistenze esistenti."
        />
        <Divider />
        <SezioneAnag
          titolo="Persone"
          icona={<People />}
          voci={anag.persone}
          etichetta={nomeCompleto}
          conteggio={(p) => anag.conteggioPersone.get(p.id) ?? 0}
          spiegaConteggio="Turni e assistenze in cui è in equipaggio"
          onAggiungi={() => void dialogoPersona(null)}
          onModifica={(p) => void dialogoPersona(p)}
          onVedi={(p) => void navigate(`/anagrafiche/persone/${p.id}`)}
          onElimina={(p) => deletePersona(db, p.id)}
          vincolo="fa parte dell'equipaggio di turni o assistenze esistenti."
        />
        <Divider />
        <SezioneAnag
          titolo="Ospedali"
          icona={<LocalHospital />}
          voci={anag.ospedali}
          etichetta={(o) => o.nome}
          secondaria={(o) => o.citta}
          conteggio={(o) => anag.conteggioOspedali.get(o.id) ?? 0}
          spiegaConteggio="Turni in cui compare"
          onAggiungi={() => void dialogoOspedale(null)}
          onModifica={(o) => void dialogoOspedale(o)}
          onVedi={(o) => void navigate(`/anagrafiche/ospedali/${o.id}`)}
          onElimina={(o) => deleteOspedale(db, o.id)}
          vincolo="è usato da servizi di turni esistenti."
          onEsporta={esporta}
          onImporta={importa}
        />
        <Divider />
        <SezioneAnag
          titolo="Tipologie turno"
          icona={<Label />}
          voci={anag.tipologie}
          etichetta={(t) => t.nome}
          colore={(t) => t.colore}
          conteggio={(t) => anag.conteggioTipologie.get(t.id) ?? 0}
          spiegaConteggio="Turni con questa tipologia"
          onAggiungi={() =>
            setDialogoColore({
              titolo: 'Nuova tipologia',
              nome: '',
              colore: null,
              salva: async (nome, colore) => void (await prova(() => saveTipologiaTurno(db, nome, colore))),
            })
          }
          onModifica={(t) =>
            setDialogoColore({
              titolo: 'Modifica tipologia',
              nome: t.nome,
              colore: t.colore,
              salva: async (nome, colore) => void (await prova(() => saveTipologiaTurno(db, nome, colore, t.id))),
            })
          }
          // Le tipologie non si eliminano, come nella versione Flutter.
          onSposta={async (da, a) => {
            await spostaTipologia(db, da, a)
            datiCambiati()
          }}
        />
      </Box>
      {dialogoColore && <DialogoNomeColore {...dialogoColore} chiudi={() => setDialogoColore(null)} />}
    </Pagina>
  )
}

function DialogoNomeColore(p: DialogoColore & { chiudi: () => void }) {
  const [nome, setNome] = useState(p.nome)
  const [colore, setColore] = useState(p.colore)
  return (
    <Dialog open onClose={p.chiudi} fullWidth maxWidth="xs">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!nome.trim()) return
          p.chiudi()
          void p.salva(nome.trim(), colore)
        }}
      >
        <DialogTitle>{p.titolo}</DialogTitle>
        <DialogContent>
          <TextField sx={{ mt: 1 }} label="Nome" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
          <Typography color="text.secondary" sx={{ fontSize: 12, mt: 2, mb: 1 }}>
            Colore
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {PALETTE.map((hex) => {
              const sel = colore === hex
              return (
                <ButtonBase
                  key={hex}
                  aria-label={hex}
                  // Toccare quello scelto lo toglie (nessun colore).
                  onClick={() => setColore(sel ? null : hex)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: hex,
                    border: sel ? 3 : 0,
                    borderColor: 'text.primary',
                    color: 'text.primary',
                  }}
                >
                  {sel && <Check sx={{ fontSize: 16 }} />}
                </ButtonBase>
              )
            })}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={p.chiudi}>Annulla</Button>
          <Button type="submit" disabled={!nome.trim()}>
            Salva
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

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
function SezioneAnag<T extends { id: string }>(p: PropsSezione<T>) {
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
                    <IconButton size="small" onClick={() => setRicerca('')}>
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

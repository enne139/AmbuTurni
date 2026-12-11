import Add from '@mui/icons-material/Add'
import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import Delete from '@mui/icons-material/Delete'
import Edit from '@mui/icons-material/Edit'
import MoreVert from '@mui/icons-material/MoreVert'
import { Box, Button, Card, IconButton, Menu, MenuItem, Stack, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ValoriCampiServizio } from '../../componenti/CampiServizio'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { CodiceChip, RigaInfo } from '../../componenti/Elementi'
import { CardNote, NotaMarkdown } from '../../componenti/Note'
import { CardEquipaggio } from '../../componenti/Equipaggio'
import { Caricamento, Errore, Pagina, useIndietro } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useCaricamento, useDati } from '../../dati/DatiContext'
import {
  deleteAssistenza,
  deleteServizio,
  deleteTurno,
  getAssistenzaById,
  getServizi,
  getTurnoById,
  spostaServizio,
} from '../../dati/helpers'
import { etichettaOspedale, type Assistenza, type Servizio, type Turno } from '../../dati/modelli'
import { formatData, formatOre } from '../../utils/format'

// Dettaglio di turni e assistenze (turno_detail.dart, assistenza_detail.dart):
// riepilogo, equipaggio, note con modifica rapida e, per i turni, i servizi
// riordinabili con le frecce.

type Tipo = 'turno' | 'assistenza'

export default function Dettaglio({ tipo }: { tipo: Tipo }) {
  const { id = '' } = useParams()
  const caricamento = useCaricamento(async () => {
    if (tipo === 'assistenza') return { attivita: await getAssistenzaById(db, id), servizi: [] as Servizio[] }
    const [attivita, servizi] = await Promise.all([getTurnoById(db, id), getServizi(db, id)])
    return { attivita, servizi }
  }, [id])
  if (caricamento.stato !== 'pronto' || !caricamento.dati.attivita) {
    return (
      <Pagina titolo={tipo === 'turno' ? 'Turno' : 'Assistenza'} indietro="/attivita">
        {caricamento.stato === 'caricamento' ? (
          <Caricamento />
        ) : (
          <Errore
            errore={
              caricamento.stato === 'errore'
                ? caricamento.errore
                : tipo === 'turno'
                  ? 'Turno non trovato'
                  : 'Assistenza non trovata'
            }
          />
        )}
      </Pagina>
    )
  }
  return <Contenuto tipo={tipo} attivita={caricamento.dati.attivita} servizi={caricamento.dati.servizi} />
}

function Contenuto({ tipo, attivita, servizi }: { tipo: Tipo; attivita: Turno | Assistenza; servizi: Servizio[] }) {
  const anag = useAnagrafiche()
  const navigate = useNavigate()
  const torna = useIndietro('/attivita')
  const { conferma, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  // Frecce spente durante uno spostamento: tocchi rapidi partirebbero da
  // indici vecchi e invertirebbero l'ordine atteso. Restano spente finché
  // non arriva la lista ricaricata (un altro array): prima si riaccendevano
  // appena scritto, con a schermo ancora l'ordine vecchio.
  const [listaSpostata, setListaSpostata] = useState<Servizio[] | null>(null)
  const riordinando = listaSpostata === servizi
  const turno = tipo === 'turno' ? (attivita as Turno) : null
  const base = tipo === 'turno' ? `/turni/${attivita.id}` : `/assistenze/${attivita.id}`

  async function elimina() {
    const ok = await conferma({
      titolo: tipo === 'turno' ? 'Elimina turno' : 'Elimina assistenza',
      testo: tipo === 'turno' ? 'Eliminare questo turno e tutti i suoi servizi?' : 'Eliminare questa assistenza?',
      conferma: 'Elimina',
      pericolo: true,
    })
    if (!ok) return
    try {
      if (tipo === 'turno') await deleteTurno(db, attivita.id)
      else await deleteAssistenza(db, attivita.id)
      datiCambiati()
      torna()
    } catch (e) {
      avvisa(`Errore durante l'eliminazione: ${messaggio(e)}`)
    }
  }

  async function eliminaServizio(s: Servizio) {
    const ok = await conferma({ titolo: 'Elimina servizio', testo: 'Eliminare questo servizio?', conferma: 'Elimina', pericolo: true })
    if (!ok) return
    try {
      await deleteServizio(db, s.id, attivita.id)
      datiCambiati()
    } catch (e) {
      avvisa(`Errore durante l'eliminazione: ${messaggio(e)}`)
    }
  }

  async function sposta(da: number, a: number) {
    if (riordinando) return
    setListaSpostata(servizi)
    try {
      await spostaServizio(db, attivita.id, da, a)
      datiCambiati()
    } catch (e) {
      setListaSpostata(null)
      avvisa(`Errore durante il riordino: ${messaggio(e)}`)
    }
  }

  return (
    <Pagina
      titolo={`${tipo === 'turno' ? 'Turno' : 'Assistenza'} ${formatData(attivita.data)}`}
      indietro="/attivita"
      azioni={
        <>
          <Tooltip title="Modifica">
            <IconButton onClick={() => void navigate(`${base}/modifica`)}>
              <Edit />
            </IconButton>
          </Tooltip>
          <Tooltip title="Elimina">
            <IconButton color="primary" onClick={elimina}>
              <Delete />
            </IconButton>
          </Tooltip>
        </>
      }
    >
      <Box sx={{ pt: 1 }}>
        <Card sx={{ mb: 2, p: 2 }}>
          <RigaInfo etichetta="Associazione" valore={attivita.associazione_nome ?? '—'} />
          <RigaInfo etichetta="Data" valore={formatData(attivita.data)} />
          <RigaInfo etichetta="Ore" valore={formatOre(attivita.ore)} />
          {turno && turno.tipologie.length > 0 && (
            <RigaInfo etichetta="Tipologia" valore={turno.tipologie.map((t) => anag.tipologia(t)?.nome ?? t).join(', ')} />
          )}
          {attivita.orario && <RigaInfo etichetta="Orario" valore={attivita.orario} />}
        </Card>
        <CardEquipaggio equipaggio={attivita} />
        {/* Sempre visibile, così la matita c'è anche a note vuote. */}
        <CardNote note={attivita.note} onModifica={() => void navigate(`${base}/note`)} />

        {turno && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography color="primary" sx={{ fontWeight: 600, fontSize: 14 }}>
                Servizi ({servizi.length})
              </Typography>
              <Button
                variant="contained"
                size="small"
                startIcon={<Add />}
                onClick={() => void navigate(`${base}/servizi/nuovo`)}
              >
                Aggiungi
              </Button>
            </Box>
            {servizi.map((s, i) => (
              <CardServizio
                key={s.id}
                servizio={s}
                indice={i}
                onModifica={() => void navigate(`${base}/servizi/${s.id}`)}
                onElimina={() => void eliminaServizio(s)}
                onSu={!riordinando && i > 0 ? () => void sposta(i, i - 1) : undefined}
                onGiu={!riordinando && i < servizi.length - 1 ? () => void sposta(i, i + 1) : undefined}
              />
            ))}
          </>
        )}
      </Box>
    </Pagina>
  )
}

function CardServizio(p: {
  servizio: Servizio
  indice: number
  onModifica: () => void
  onElimina: () => void
  onSu?: () => void
  onGiu?: () => void
}) {
  const anag = useAnagrafiche()
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const s = p.servizio
  const osp = anag.ospedale(s.ospedale_id)
  return (
    <Card sx={{ mb: 1, p: 1.5, display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
      <Box
        sx={(t) => ({
          width: 28,
          height: 28,
          flexShrink: 0,
          borderRadius: '6px',
          display: 'grid',
          placeItems: 'center',
          fontSize: 12,
          fontWeight: 700,
          bgcolor: alpha(t.palette.text.primary, 0.12),
        })}
      >
        {p.indice + 1}
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={0.75} sx={{ minHeight: 4 }}>
          <CodiceChip codice={s.codice_chiamata} prefisso="C" />
          <CodiceChip codice={s.codice_uscita} prefisso="U" />
        </Stack>
        {osp && (
          <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.5 }}>
            {etichettaOspedale(osp)}
          </Typography>
        )}
        {/* Stesso ordine del modulo: descrizione, poi i campi personalizzati. */}
        {s.descrizione && (
          <Box sx={{ mt: 0.5 }}>
            <NotaMarkdown testo={s.descrizione} piccola />
          </Box>
        )}
        <ValoriCampiServizio campi={anag.campiVisibili} valori={s.campi} />
      </Box>
      <Stack>
        <IconButton size="small" disabled={!p.onSu} onClick={p.onSu} aria-label="Sposta su">
          <ArrowUpward sx={{ fontSize: 18 }} />
        </IconButton>
        <IconButton size="small" disabled={!p.onGiu} onClick={p.onGiu} aria-label="Sposta giù">
          <ArrowDownward sx={{ fontSize: 18 }} />
        </IconButton>
      </Stack>
      <IconButton size="small" onClick={(e) => setMenu(e.currentTarget)} aria-label="Altro">
        <MoreVert sx={{ fontSize: 18 }} />
      </IconButton>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setMenu(null)
            p.onModifica()
          }}
        >
          Modifica
        </MenuItem>
        <MenuItem
          sx={{ color: 'primary.main' }}
          onClick={() => {
            setMenu(null)
            p.onElimina()
          }}
        >
          Elimina
        </MenuItem>
      </Menu>
    </Card>
  )
}

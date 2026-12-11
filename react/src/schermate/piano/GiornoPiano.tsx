import EditCalendarOutlined from '@mui/icons-material/EditCalendarOutlined'
import Person from '@mui/icons-material/Person'
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined'
import WarningAmber from '@mui/icons-material/WarningAmber'
import {
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { generaIcs } from '../../piano/calendarioIcs'
import { buco, ETICHETTA_RUOLO, orarioParsed, perRicerca, senzaTitolo, type PianoMensile, type SlotPiano } from '../../piano/pianoMensile'
import { salvaCalendario } from '../../piano/salvaCalendario'
import { dataIso } from '../../utils/format'
import {
  COLORE_NOME_CERCATO,
  colorePerSlot,
  etichettaCentralino,
  etichettaEvento,
  titoloEvento,
  indiceParola,
  prioritaBlocco,
  titoloBlocco,
} from './aspetto'

// Dettaglio di un giorno del Piano turni: blocchi di servizio con i loro
// posti, il nome cercato evidenziato e l'aggiunta al calendario.

export function Pallino({ colore, dimensione = 7 }: { colore: string; dimensione?: number }) {
  return <Box component="span" sx={{ width: dimensione, height: dimensione, borderRadius: '50%', bgcolor: colore, display: 'inline-block', flexShrink: 0 }} />
}

/** Una card per blocco, nell'ordine di prioritaBlocco; a parità la parola del turno, poi il foglio. */
export function DettaglioGiorno({ piano, slots, esclusi, nomeCercato }: { piano: PianoMensile; slots: SlotPiano[]; esclusi: Set<string>; nomeCercato: string }) {
  const blocchi = new Map<number, SlotPiano[]>()
  for (const s of slots) blocchi.set(s.blocco, [...(blocchi.get(s.blocco) ?? []), s])
  const ordinati = [...blocchi.values()]
    .map((g, i) => ({ g, i }))
    .sort((a, b) => prioritaBlocco(a.g) - prioritaBlocco(b.g) || indiceParola(a.g[0]) - indiceParola(b.g[0]) || a.i - b.i)
  return (
    <Box sx={{ pb: 2 }}>
      {ordinati.map(({ g }) => (
        <CardBlocco key={g[0].blocco} piano={piano} gruppo={g} esclusi={esclusi} nomeCercato={nomeCercato} />
      ))}
    </Box>
  )
}

/** Un turno nel calendario del telefono o del computer, come file .ics. */
function aggiungiAlCalendario(piano: PianoMensile, slot: SlotPiano) {
  const intervallo = piano.intervalloEvento(slot)
  if (!intervallo) return // il pulsante non compare senza orario
  const [inizio, fine] = intervallo
  const titolo = titoloEvento(slot)
  // L'etichetta può venire dal foglio ("CVB", ma anche testo con spazi o "/"): nel nome del file solo lettere, cifre, "_" e "-".
  salvaCalendario(generaIcs([{ titolo, inizio, fine }]), `cvs_${dataIso(inizio)}_${etichettaEvento(slot).replace(/[^A-Za-z0-9_-]+/g, '_')}.ics`)
}

const intestazione = { color: 'text.disabled', fontSize: 10, fontWeight: 600 } as const

function CardBlocco({ piano, gruppo, esclusi, nomeCercato }: { piano: PianoMensile; gruppo: SlotPiano[]; esclusi: Set<string>; nomeCercato: string }) {
  const [note, setNote] = useState(false)
  const primo = gruppo[0]
  // Orari diversi (centralino diurno, mattina e pomeriggio): orario e
  // pulsante calendario vanno su ogni riga, un pulsante solo non saprebbe
  // quale evento creare.
  const orariDiversi = new Set(gruppo.map((s) => s.orario)).size > 1
  const conOrario = !orariDiversi && orarioParsed(primo) !== null
  const conNota = gruppo.filter((s) => s.note)
  return (
    <Card sx={{ mb: 1.25, p: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Pallino colore={colorePerSlot(primo)} dimensione={8} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{titoloBlocco(gruppo)}</Typography>
          {/* Con più assistenze nello stesso giorno "Assistenza" da solo non dice quale. */}
          {primo.macro === 'ASSISTENZA' && primo.descrizione && (
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              {primo.descrizione}
            </Typography>
          )}
          {/* Nomi senza titolo né orario: forse compilato a metà o annullato, va guardato il foglio. */}
          {senzaTitolo(primo) && (
            <Typography color="primary" sx={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <WarningAmber sx={{ fontSize: 14 }} />
              Nel foglio manca il titolo del blocco: da sistemare
            </Typography>
          )}
        </Box>
        {/* Le note restano fuori dalla card per non allungarla. */}
        {conNota.length > 0 && (
          <Tooltip title="Note">
            <IconButton size="small" onClick={() => setNote(true)} sx={{ color: 'text.secondary' }}>
              <StickyNote2Outlined sx={{ fontSize: 20 }} />
            </IconButton>
          </Tooltip>
        )}
        {/* Senza l'orario nel foglio l'evento non avrebbe inizio e fine. */}
        {conOrario && (
          <>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              {primo.orario}
            </Typography>
            <Tooltip title="Aggiungi al calendario">
              <IconButton size="small" onClick={() => aggiungiAlCalendario(piano, primo)} sx={{ color: 'text.secondary' }}>
                <EditCalendarOutlined sx={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
          </>
        )}
      </Box>
      {/* Le due colonne del foglio: senza intestazione i sostituti sembrerebbero altri membri dell'equipaggio. */}
      <Box sx={{ display: 'flex', mt: 1, mb: 0.25 }}>
        <Box sx={{ width: 90, flexShrink: 0 }} />
        <Typography sx={{ ...intestazione, flex: 1 }}>DI TURNO</Typography>
        <Typography sx={{ ...intestazione, flex: 1 }}>SOSTITUTI</Typography>
      </Box>
      {gruppo.map((s, i) => (
        <RigaSlot key={i} piano={piano} slot={s} escluso={esclusi.has(s.ruolo)} nomeCercato={nomeCercato} calendarioInRiga={orariDiversi} />
      ))}
      <Dialog open={note} onClose={() => setNote(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontSize: 16 }}>Note · {titoloBlocco(gruppo)}</DialogTitle>
        <DialogContent>
          {/* Ruolo e chi è in servizio accanto alla nota: si capisce subito a chi si riferisce. */}
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td': { py: 0.75, px: 0.5, fontSize: 13, verticalAlign: 'top' }, '& tr + tr td': { borderTop: 1, borderColor: 'divider' } }}>
            <tbody>
              <tr>
                {['RUOLO', 'IN SERVIZIO', 'NOTA'].map((t) => (
                  <Box component="td" key={t} sx={{ color: 'text.secondary', fontSize: '11px !important', fontWeight: 600 }}>
                    {t}
                  </Box>
                ))}
              </tr>
              {conNota.map((s, i) => (
                <tr key={i}>
                  <Box component="td" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    {s.ruolo === 'centralino' ? etichettaCentralino(s) : ETICHETTA_RUOLO[s.ruolo]}
                  </Box>
                  {/* Regola di giorniInServizio: il sostituto se c'è, altrimenti il titolare. */}
                  <td>{s.sostituti || s.titolare || '—'}</td>
                  <td>{s.note}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNote(false)}>Chiudi</Button>
        </DialogActions>
      </Dialog>
    </Card>
  )
}

function Nome({ testo, segnalino, sx }: { testo: string; segnalino: boolean; sx: object }) {
  return (
    <Typography sx={{ fontSize: 13, flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 0.4, ...sx }}>
      <span>{testo}</span>
      {/* Lo stesso segnalino del calendario: il nome cercato si trova a colpo d'occhio. */}
      {segnalino && <Person sx={{ fontSize: 11, color: COLORE_NOME_CERCATO }} />}
    </Typography>
  )
}

function RigaSlot({ piano, slot, escluso, nomeCercato, calendarioInRiga }: { piano: PianoMensile; slot: SlotPiano; escluso: boolean; nomeCercato: string; calendarioInRiga: boolean }) {
  const q = perRicerca(nomeCercato.trim())
  const corrisponde = (t: string) => q !== '' && perRicerca(t).includes(q)
  // Per il centralino la fascia distingue gli slot del blocco, per gli altri è nel titolo.
  const etichetta = slot.ruolo === 'centralino' ? etichettaCentralino(slot) : ETICHETTA_RUOLO[slot.ruolo]
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', py: 0.25 }}>
      <Typography color="text.secondary" sx={{ fontSize: 13, width: 90, flexShrink: 0 }}>
        {etichetta}
      </Typography>
      {/* Un posto libero (riga SOC/ALL vuota) non è un buco: va nel ramo sotto, coi trattini. */}
      {buco(slot) ? (
        // Buco di un ruolo escluso dal filtro: trattino neutro, non conta come buco.
        <Typography sx={{ flex: 2, fontSize: 13, color: escluso ? 'text.disabled' : 'primary.main', fontWeight: escluso ? 400 : 700 }}>{escluso ? '—' : 'MANCANTE'}</Typography>
      ) : (
        <>
          {/* Un titolare sostituito quel giorno non lavora: niente segnalino. */}
          <Nome testo={slot.titolare || '—'} segnalino={corrisponde(slot.titolare) && !slot.sostituti} sx={{ color: slot.titolare ? 'text.primary' : 'text.disabled' }} />
          <Nome
            testo={slot.sostituti || '—'}
            segnalino={corrisponde(slot.sostituti)}
            sx={{ color: slot.sostituti ? 'text.secondary' : 'text.disabled', fontStyle: slot.sostituti ? 'italic' : 'normal' }}
          />
        </>
      )}
      {calendarioInRiga && orarioParsed(slot) && (
        <Tooltip title={`Aggiungi al calendario (${slot.orario})`}>
          <IconButton size="small" onClick={() => aggiungiAlCalendario(piano, slot)} sx={{ p: 0, ml: 0.5, color: 'text.secondary' }}>
            <EditCalendarOutlined sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  )
}

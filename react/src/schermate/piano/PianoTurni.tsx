import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import Download from '@mui/icons-material/Download'
import EditCalendarOutlined from '@mui/icons-material/EditCalendarOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import FilterList from '@mui/icons-material/FilterList'
import History from '@mui/icons-material/History'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import MoreVert from '@mui/icons-material/MoreVert'
import OpenInNew from '@mui/icons-material/OpenInNew'
import Person from '@mui/icons-material/Person'
import PersonSearch from '@mui/icons-material/PersonSearch'
import Refresh from '@mui/icons-material/Refresh'
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined'
import TableChartOutlined from '@mui/icons-material/TableChartOutlined'
import WarningAmber from '@mui/icons-material/WarningAmber'
import {
  alpha,
  Box,
  Button,
  ButtonBase,
  Card,
  CardActionArea,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Pagina } from '../../componenti/Pagina'
import { generaIcs, type EventoCalendario } from '../../piano/calendarioIcs'
import { assistenza, buco, ETICHETTA_RUOLO, orarioParsed, RUOLI_PIANO, senzaTitolo, type PianoMensile, type SlotPiano } from '../../piano/pianoMensile'
import { salvaCalendario } from '../../piano/salvaCalendario'
import {
  apriFoglioSalvato,
  avvia,
  applicaNomeTutorial,
  cambiaFoglio,
  carica,
  chiaveMese,
  chiaveMeseOffset,
  eliminaFoglio,
  etichettaMese,
  setGiorno,
  setUrl,
  sincronizzaFogli,
  toggleRuolo,
  usePiano,
  type StatoPiano,
} from '../../piano/statoPiano'
import { useStatoApp } from '../../stato/StatoApp'
import { dataIso, formatData, GIORNI_SETTIMANA, MESI } from '../../utils/format'
import {
  COLORE_ALTRO,
  COLORE_ASSISTENZA,
  COLORE_NOME_CERCATO,
  COLORI_PAROLA,
  colorePerSlot,
  ETICHETTA_PAROLA,
  etichettaCentralino,
  etichettaEvento,
  indiceParola,
  ora,
  PAROLE,
  parola,
  prioritaBlocco,
  titoloBlocco,
} from './aspetto'

// Tool "Piano turni" (piano_turni_screen.dart): il foglio Google mensile
// dei turni dell'associazione come calendario. Pallini colorati per fascia
// sui giorni con buchi, tocco su un giorno per gli equipaggi blocco per
// blocco. Lo stato vive in piano/statoPiano.ts, così piano e giorno scelto
// restano anche cambiando scheda.

export default function PianoTurni() {
  const p = usePiano()
  const { navigazione, nomeDalTutorial } = useStatoApp()

  useEffect(() => {
    void avvia()
  }, [])
  // Cognome scritto nel primo passo del tutorial: i segnalini compaiono
  // subito, senza passare dalla ricerca.
  useEffect(() => applicaNomeTutorial(nomeDalTutorial), [nomeDalTutorial])

  return (
    <Pagina
      titolo="Piano turni"
      // Dal menu Tools si torna indietro; dalla barra in basso no.
      indietro={navigazione.pianoTurniInNavbar ? undefined : '/tools'}
      azioni={p.piano && !p.caricando ? <AzioniPiano p={p} piano={p.piano} /> : undefined}
    >
      {p.caricando ? <Caricamento /> : p.piano ? <Calendario p={p} piano={p.piano} /> : <Modulo p={p} />}
    </Pagina>
  )
}

/** Fogli dal mese più recente: "2026-07" si ordina come testo. */
const chiaviOrdinate = (fogli: Record<string, string>) => Object.keys(fogli).sort((a, b) => b.localeCompare(a))

function AzioniPiano({ p, piano }: { p: StatoPiano; piano: PianoMensile }) {
  const navigate = useNavigate()
  const { avvisa } = useDialoghi()
  const [menuRuoli, setMenuRuoli] = useState<HTMLElement | null>(null)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [fogliAperti, setFogliAperti] = useState(false)

  const ricaricaTutto = async () => {
    try {
      const nuovi = await sincronizzaFogli(true)
      if (nuovi > 0) avvisa(nuovi === 1 ? '1 nuovo foglio dal server.' : `${nuovi} nuovi fogli dal server.`)
    } catch (e) {
      avvisa(`Impossibile aggiornare l'elenco dei fogli dal server: ${messaggio(e)}`)
    }
    await carica()
  }

  // Fuori resta solo il filtro ruoli, il resto nel menu ⋮: con sei icone
  // il titolo si tagliava sul telefono.
  const voci: { icona: ReactNode; etichetta: string; azione: () => void }[] = [
    { icona: <PersonSearch />, etichetta: 'Cerca volontario', azione: () => void navigate('/piano-turni/cerca') },
    ...(Object.keys(p.fogli).length > 1 ? [{ icona: <History />, etichetta: 'Fogli salvati', azione: () => setFogliAperti(true) }] : []),
    {
      icona: <OpenInNew />,
      etichetta: 'Apri il foglio nel browser',
      azione: () => {
        const url = p.url.trim()
        if (url) window.open(url, '_blank', 'noopener')
      },
    },
    { icona: <EditOutlined />, etichetta: 'Cambia foglio', azione: cambiaFoglio },
    { icona: <Refresh />, etichetta: 'Ricarica', azione: () => void ricaricaTutto() },
  ]

  return (
    <>
      <Tooltip title="Ruoli da contare nei buchi">
        <IconButton color="inherit" onClick={(e) => setMenuRuoli(e.currentTarget)}>
          {/* Colorata quando un ruolo è escluso: col menu chiuso è l'unico segno del filtro. */}
          <FilterList color={p.ruoliEsclusi.length > 0 ? 'primary' : 'inherit'} />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={menuRuoli} open={menuRuoli !== null} onClose={() => setMenuRuoli(null)}>
        {/* Niente voce per gli aggiuntivi: non sono mai un buco. Il menu resta aperto a ogni spunta. */}
        {RUOLI_PIANO.filter((r) => r !== 'aggiuntivo').map((r) => (
          <MenuItem key={r} dense onClick={() => toggleRuolo(r)}>
            <Checkbox size="small" checked={!p.ruoliEsclusi.includes(r)} sx={{ p: 0, mr: 1.5 }} />
            {ETICHETTA_RUOLO[r]}
          </MenuItem>
        ))}
      </Menu>
      <Tooltip title="Altre azioni">
        <IconButton color="inherit" edge="end" onClick={(e) => setMenu(e.currentTarget)}>
          <MoreVert />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        {voci.map((v) => (
          <MenuItem
            key={v.etichetta}
            onClick={() => {
              setMenu(null)
              v.azione()
            }}
          >
            <ListItemIcon>{v.icona}</ListItemIcon>
            {v.etichetta}
          </MenuItem>
        ))}
      </Menu>
      <Dialog open={fogliAperti} onClose={() => setFogliAperti(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontSize: 16 }}>Fogli salvati</DialogTitle>
        <List dense sx={{ pb: 2 }}>
          {chiaviOrdinate(p.fogli).map((k) => (
            <ListItemButton
              key={k}
              onClick={() => {
                setFogliAperti(false)
                void apriFoglioSalvato(k)
              }}
            >
              <ListItemIcon>
                <TableChartOutlined fontSize="small" color={k === chiaveMese(piano) ? 'primary' : 'inherit'} />
              </ListItemIcon>
              <ListItemText primary={etichettaMese(k)} />
            </ListItemButton>
          ))}
        </List>
      </Dialog>
    </>
  )
}

/** Nessun piano a schermo: link da incollare e fogli già usati. */
function Modulo({ p }: { p: StatoPiano }) {
  const { avvisa } = useDialoghi()
  const copia = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      avvisa('Link copiato negli appunti')
    } catch {
      avvisa('Impossibile copiare il link.')
    }
  }
  return (
    <Box sx={{ py: 1 }}>
      {/* Solo dal tentativo automatico: informativo, non un errore. */}
      {p.messaggioPrimoAvvio && (
        <Box sx={{ display: 'flex', gap: 1, p: 1.25, mb: 1.5, borderRadius: '8px', bgcolor: (t) => alpha(t.palette.text.primary, 0.06) }}>
          <InfoOutlined sx={{ fontSize: 16, mt: 0.25, color: 'text.secondary' }} />
          <Typography color="text.secondary" sx={{ fontSize: 13 }}>
            {p.messaggioPrimoAvvio}
          </Typography>
        </Box>
      )}
      <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1.5 }}>
        Incolla il link del foglio Google dei turni del mese (condiviso con "chiunque abbia il link").
      </Typography>
      <TextField
        fullWidth
        label="Link foglio Google Sheets"
        placeholder="https://docs.google.com/spreadsheets/d/..."
        value={p.url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void carica()
        }}
        slotProps={{ htmlInput: { inputMode: 'url' } }}
      />
      <Button fullWidth variant="contained" startIcon={<Download />} onClick={() => void carica()} sx={{ mt: 1.5 }}>
        Carica piano
      </Button>
      {p.errore && (
        <Typography color="primary" sx={{ fontSize: 13, mt: 1.5 }}>
          {p.errore}
        </Typography>
      )}
      {/* Un tocco riapre il mese senza incollare di nuovo il link. */}
      {Object.keys(p.fogli).length > 0 && (
        <>
          <Typography color="primary" sx={{ fontWeight: 600, fontSize: 14, mt: 2.5, mb: 0.5 }}>
            Fogli salvati
          </Typography>
          {chiaviOrdinate(p.fogli).map((k) => (
            <Card key={k} sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
              <CardActionArea onClick={() => void apriFoglioSalvato(k)} sx={{ display: 'flex', justifyContent: 'flex-start', gap: 2, px: 2, py: 1.25 }}>
                <TableChartOutlined fontSize="small" sx={{ color: 'text.secondary' }} />
                <Typography sx={{ fontSize: 14 }}>{etichettaMese(k)}</Typography>
              </CardActionArea>
              <Tooltip title="Copia link">
                <IconButton size="small" onClick={() => void copia(p.fogli[k])} sx={{ color: 'text.disabled' }}>
                  <ContentCopyOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
              {/* Toglie solo il link salvato, non il foglio Google: niente conferma. */}
              <Tooltip title="Rimuovi dai salvati">
                <IconButton size="small" onClick={() => eliminaFoglio(k)} sx={{ color: 'text.disabled', mr: 1 }}>
                  <DeleteOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            </Card>
          ))}
        </>
      )}
    </Box>
  )
}

function Pallino({ colore, dimensione = 7 }: { colore: string; dimensione?: number }) {
  return <Box component="span" sx={{ width: dimensione, height: dimensione, borderRadius: '50%', bgcolor: colore, display: 'inline-block', flexShrink: 0 }} />
}

function Calendario({ p, piano }: { p: StatoPiano; piano: PianoMensile }) {
  const { avvisa, conferma } = useDialoghi()
  const esclusi = new Set(p.ruoliEsclusi)
  const slotsGiorno = piano.delGiorno(p.giorno)
  const buchiGiorno = piano.buchiDelGiorno(p.giorno, esclusi)
  // giorniInServizio e non cercaNome: un titolare sostituito non lavora.
  const giorniConNome = piano.giorniInServizio(p.nomeCercato)
  const nome = p.nomeCercato.trim()
  // Turni grigi, senza mattina/pomeriggio/sera/notte nel foglio (assistenze e gettoni hanno già il loro colore).
  const giorniMese = Array.from({ length: piano.giorniNelMese }, (_, i) => piano.delGiorno(i + 1))
  const conTurniSenzaFascia = giorniMese.some((g) => g.some((s) => !assistenza(s) && parola(s) === null))
  // Blocchi con i nomi ma senza titolo nel foglio: qualcosa da sistemare nel foglio, da segnalare.
  const daSistemare = (giorno: number) => piano.delGiorno(giorno).some(senzaTitolo)
  const conDaSistemare = giorniMese.some((g) => g.some(senzaTitolo))

  /**
   * Tutti i turni del mese del nome cercato in un solo .ics, con la stessa
   * regola del segnalino. Prima un riepilogo: i turni senza orario nel
   * foglio non diventano eventi, e l'utente deve saperlo.
   */
  const aggiungiTutti = async () => {
    const eventi: EventoCalendario[] = []
    const visti = new Set<string>()
    let senzaOrario = 0
    for (const s of piano.slotInServizio(nome)) {
      const intervallo = piano.intervalloEvento(s)
      if (!intervallo) {
        senzaOrario++
        continue
      }
      const [inizio, fine] = intervallo
      const titolo = `CVS (${etichettaEvento(s)})`
      // Stesso turno su più righe dello stesso blocco: un evento solo.
      const chiave = `${inizio.getTime()}|${fine.getTime()}|${titolo}`
      if (!visti.has(chiave)) {
        visti.add(chiave)
        eventi.push({ titolo, inizio, fine })
      }
    }
    if (eventi.length === 0) {
      avvisa(senzaOrario > 0 ? `I turni di ${nome} in questo mese non hanno un orario nel foglio.` : `Nessun turno di ${nome} in questo mese.`)
      return
    }
    const ok = await conferma({
      titolo: 'Aggiungi al calendario',
      conferma: 'Crea file',
      testo: (
        <>
          <Typography sx={{ mb: 1 }}>
            {eventi.length} turni di {nome} in {MESI[piano.mese - 1]} {piano.anno}:
          </Typography>
          {eventi.map((e) => (
            <Typography key={`${e.inizio.getTime()}${e.titolo}`} sx={{ fontSize: 13, py: 0.25 }}>
              {formatData(dataIso(e.inizio))} {ora(e.inizio)}-{ora(e.fine)} · {e.titolo}
            </Typography>
          ))}
          {senzaOrario > 0 && (
            <Typography color="text.secondary" sx={{ fontSize: 12, mt: 1 }}>
              {senzaOrario} turni esclusi: senza orario nel foglio.
            </Typography>
          )}
        </>
      ),
    })
    if (!ok) return
    salvaCalendario(generaIcs(eventi), `cvs_turni_${piano.anno}_${String(piano.mese).padStart(2, '0')}.ics`)
  }

  // Settimana dal lunedì: celle vuote prima del giorno 1.
  const offset = (new Date(piano.anno, piano.mese - 1, 1).getDay() + 6) % 7
  const celle = Math.ceil((offset + piano.giorniNelMese) / 7) * 7
  const oggi = new Date()
  const meseCorrente = oggi.getFullYear() === piano.anno && oggi.getMonth() + 1 === piano.mese

  const pulsanteMese = (delta: number, etichetta: string, freccia: string) => {
    // Ogni mese ha un suo foglio: senza il link di quel mese non c'è niente da scaricare.
    const chiave = chiaveMeseOffset(piano, delta)
    const disponibile = chiave in p.fogli
    return (
      <Tooltip title={disponibile ? `${etichetta} (${etichettaMese(chiave)})` : `${etichetta}: nessun foglio salvato`}>
        <span>
          <IconButton size="small" disabled={!disponibile} onClick={() => void apriFoglioSalvato(chiave)} aria-label={etichetta}>
            <Typography sx={{ fontSize: 22, lineHeight: 1, width: 24 }}>{freccia}</Typography>
          </IconButton>
        </span>
      </Tooltip>
    )
  }

  return (
    <Box sx={{ py: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        {pulsanteMese(-1, 'Mese precedente', '‹')}
        <Box sx={{ flexGrow: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 0.75 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 16 }}>
            {MESI[piano.mese - 1]} {piano.anno}
          </Typography>
          {/* Aggiornamento in sottofondo fallito: si vede la copia in cache. */}
          {p.errore && (
            <Tooltip title={p.errore}>
              <WarningAmber color="primary" sx={{ fontSize: 16 }} />
            </Tooltip>
          )}
        </Box>
        {pulsanteMese(1, 'Mese successivo', '›')}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.25, rowGap: 0.25, alignItems: 'center', px: 1, py: 0.25 }}>
        {PAROLE.map((p) => (
          <VoceLegenda key={p} colore={COLORI_PAROLA[p]} testo={ETICHETTA_PAROLA[p]} />
        ))}
        {/* Il grigio solo nei mesi con turni senza fascia nel foglio: negli altri non corrisponderebbe a nulla. */}
        {conTurniSenzaFascia && <VoceLegenda colore={COLORE_ALTRO} testo="Altro" />}
        <VoceLegenda colore={COLORE_ASSISTENZA} testo="Assist./Gettone" />
        {conDaSistemare && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: 'primary.main' }}>
            <WarningAmber sx={{ fontSize: 11 }} />
            <Typography sx={{ fontSize: 10 }}>Da sistemare</Typography>
          </Box>
        )}
        {/* Di chi sono i segnalini persona, che possono restare da una sessione passata. */}
        {nome && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: COLORE_NOME_CERCATO }}>
              <Person sx={{ fontSize: 11 }} />
              <Typography sx={{ fontSize: 10 }}>{nome}</Typography>
            </Box>
            <Tooltip title="Aggiungi i miei turni al calendario">
              <IconButton size="small" onClick={() => void aggiungiTutti()} sx={{ p: 0.25, color: COLORE_NOME_CERCATO }}>
                <EditCalendarOutlined sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          </>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', px: 0.5, mt: 0.5 }}>
        {GIORNI_SETTIMANA.map((g) => (
          <Typography key={g} color="text.disabled" sx={{ textAlign: 'center', fontSize: 11, fontWeight: 600, py: 0.5 }}>
            {g}
          </Typography>
        ))}
        {Array.from({ length: celle }, (_, i) => {
          const giorno = i - offset + 1
          if (giorno < 1 || giorno > piano.giorniNelMese) return <Box key={i} sx={{ height: 44 }} />
          const senzaDati = piano.delGiorno(giorno).length === 0
          const buchi = piano.buchiDelGiorno(giorno, esclusi)
          const scelto = giorno === p.giorno
          const isOggi = meseCorrente && oggi.getDate() === giorno
          return (
            <ButtonBase
              key={i}
              onClick={() => setGiorno(giorno)}
              sx={(t) => ({
                height: 44,
                m: '1px',
                borderRadius: '8px',
                position: 'relative',
                flexDirection: 'column',
                bgcolor: scelto ? alpha(t.palette.primary.main, 0.18) : undefined,
                border: 1,
                borderColor: scelto ? 'primary.main' : isOggi ? alpha(t.palette.text.primary, 0.24) : 'transparent',
              })}
            >
              <Typography
                sx={{
                  fontSize: 13,
                  lineHeight: 1.3,
                  fontWeight: scelto || isOggi ? 700 : 400,
                  // Giorno senza scheda nel foglio: attenuato, non sembra un giorno senza buchi.
                  color: senzaDati ? 'text.disabled' : isOggi ? 'primary.main' : 'text.primary',
                }}
              >
                {giorno}
              </Typography>
              <Box sx={{ height: 8, display: 'flex', gap: '2px', alignItems: 'center' }}>
                {buchi.slice(0, 4).map((b, j) => (
                  <Pallino key={j} colore={colorePerSlot(b)} dimensione={5} />
                ))}
              </Box>
              {/* Nell'angolo e non fra i pallini, che dicono un'altra cosa (ruoli scoperti). */}
              {giorniConNome.has(giorno) && <Person sx={{ position: 'absolute', top: 2, right: 3, fontSize: 10, color: COLORE_NOME_CERCATO }} />}
              {/* Nell'altro angolo: un blocco senza titolo nel foglio, da sistemare. */}
              {daSistemare(giorno) && <WarningAmber sx={{ position: 'absolute', top: 2, left: 3, fontSize: 10, color: 'primary.main' }} />}
            </ButtonBase>
          )
        })}
      </Box>

      <Divider sx={{ mt: 0.5 }} />
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, px: 0.5, pt: 1.25, pb: 0.5 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
          {p.giorno} {MESI[piano.mese - 1]}
        </Typography>
        <Typography color={buchiGiorno.length ? 'primary' : 'text.secondary'} sx={{ fontSize: 13, fontWeight: buchiGiorno.length ? 600 : 400 }}>
          {buchiGiorno.length === 0 ? 'nessun buco' : buchiGiorno.length === 1 ? '1 buco' : `${buchiGiorno.length} buchi`}
        </Typography>
        {daSistemare(p.giorno) && (
          <Typography color="primary" sx={{ fontSize: 13, fontWeight: 600 }}>
            · da sistemare
          </Typography>
        )}
      </Box>
      {slotsGiorno.length === 0 ? (
        <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 13, py: 4 }}>
          Nessun dato per questo giorno
        </Typography>
      ) : (
        <DettaglioGiorno piano={piano} slots={slotsGiorno} esclusi={esclusi} nomeCercato={nome} />
      )}
    </Box>
  )
}

function VoceLegenda({ colore, testo }: { colore: string; testo: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
      <Pallino colore={colore} />
      <Typography color="text.secondary" sx={{ fontSize: 10 }}>
        {testo}
      </Typography>
    </Box>
  )
}

/** Una card per blocco, nell'ordine di prioritaBlocco; a parità la parola del turno, poi il foglio. */
function DettaglioGiorno({ piano, slots, esclusi, nomeCercato }: { piano: PianoMensile; slots: SlotPiano[]; esclusi: Set<string>; nomeCercato: string }) {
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
  const titolo = `CVS (${etichettaEvento(slot)})`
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
  const q = nomeCercato.toLowerCase()
  const corrisponde = (t: string) => q !== '' && t.toLowerCase().includes(q)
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

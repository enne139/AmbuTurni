import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import Download from '@mui/icons-material/Download'
import EditOutlined from '@mui/icons-material/EditOutlined'
import FilterList from '@mui/icons-material/FilterList'
import History from '@mui/icons-material/History'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import MoreVert from '@mui/icons-material/MoreVert'
import OpenInNew from '@mui/icons-material/OpenInNew'
import PersonSearch from '@mui/icons-material/PersonSearch'
import Refresh from '@mui/icons-material/Refresh'
import TableChartOutlined from '@mui/icons-material/TableChartOutlined'
import {
  alpha,
  Box,
  Button,
  Card,
  CardActionArea,
  Checkbox,
  Dialog,
  DialogTitle,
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
import { ETICHETTA_RUOLO, RUOLI_PIANO, type PianoMensile } from '../../piano/pianoMensile'
import {
  apriFoglioSalvato,
  avvia,
  applicaNomeTutorial,
  cambiaFoglio,
  carica,
  chiaveMese,
  eliminaFoglio,
  estraiSheetId,
  etichettaMese,
  setUrl,
  sincronizzaFogli,
  toggleRuolo,
  usePiano,
  type StatoPiano,
} from '../../piano/statoPiano'
import { useStatoApp } from '../../stato/StatoApp'
import { Calendario } from './CalendarioPiano'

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
        // Il link arriva anche da un backup o dal backend: si apre solo un
        // foglio Google, mai un altro indirizzo.
        const url = p.url.trim()
        const id = estraiSheetId(url)
        if (url.startsWith('https://docs.google.com/')) window.open(url, '_blank', 'noopener')
        else if (id) window.open(`https://docs.google.com/spreadsheets/d/${id}`, '_blank', 'noopener')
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

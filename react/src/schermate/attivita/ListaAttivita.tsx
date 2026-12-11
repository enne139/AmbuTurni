import Add from '@mui/icons-material/Add'
import CalendarMonth from '@mui/icons-material/CalendarMonth'
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined'
import Close from '@mui/icons-material/Close'
import FilterList from '@mui/icons-material/FilterList'
import GroupsOutlined from '@mui/icons-material/GroupsOutlined'
import LocalHospitalOutlined from '@mui/icons-material/LocalHospitalOutlined'
import Search from '@mui/icons-material/Search'
import ViewList from '@mui/icons-material/ViewList'
import { Box, IconButton, InputBase, Menu, MenuItem, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { CalendarioMensile } from '../../componenti/CalendarioMensile'
import { CardAssistenza, CardTurno } from '../../componenti/Elementi'
import { Caricamento, Errore, Pagina, Vuoto } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useCaricamento } from '../../dati/DatiContext'
import { getAssistenze, getTurni } from '../../dati/helpers'
import type { Assistenza, Turno } from '../../dati/modelli'
import { filtroEsistente, useRicordato } from '../../stato/ricordato'
import { coloreDaHex, COLORI } from '../../tema'
import { dataIso } from '../../utils/format'
import { leggiBool, PREF, scriviPref } from '../../utils/prefs'

// Scheda Attività: Turni e Assistenze con un selettore sotto la barra
// (app_navigator.dart, _AttivitaTab). Le due liste sono uguali tranne che
// per i dati: filtro per associazione, ricerca, vista calendario e +.
// L'eliminazione dalla lista non c'è di proposito: si elimina solo dal
// cestino del dettaglio, per non cancellare per sbaglio scorrendo.

type Sezione = 'turni' | 'assistenze'

export default function Attivita() {
  const [sezione, setSezione] = useRicordato<Sezione>('attivita.sezione', 'turni')
  const navigate = useNavigate()
  const selettore = (
    <Box sx={{ px: 2, pt: 0.25, pb: 1.25 }}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={sezione}
        onChange={(_, v: Sezione | null) => v && setSezione(v)}
        sx={{
          '& .MuiToggleButton-root': { fontSize: 13, fontWeight: 600, gap: 0.75, py: 0.5 },
          '& .Mui-selected': { bgcolor: `${alpha(COLORI.primario, 0.25)} !important` },
        }}
      >
        <ToggleButton value="turni">
          <CalendarTodayOutlined sx={{ fontSize: 16 }} /> Turni
        </ToggleButton>
        <ToggleButton value="assistenze">
          <LocalHospitalOutlined sx={{ fontSize: 16 }} /> Assistenze
        </ToggleButton>
      </ToggleButtonGroup>
    </Box>
  )
  // Anagrafiche qui e non in Impostazioni: si usano proprio insieme a
  // turni e assistenze (persona o ospedale nuovo da creare al volo).
  const anagrafiche = (
    <Tooltip title="Anagrafiche">
      <IconButton onClick={() => void navigate('/anagrafiche')}>
        <GroupsOutlined />
      </IconButton>
    </Tooltip>
  )
  return <ListaAttivita key={sezione} sezione={sezione} selettore={selettore} azioniExtra={anagrafiche} />
}

function ListaAttivita({ sezione, selettore, azioniExtra }: { sezione: Sezione; selettore: ReactNode; azioniExtra: ReactNode }) {
  const navigate = useNavigate()
  const anag = useAnagrafiche()
  const turni = sezione === 'turni'
  const [filtroRicordato, setFiltro] = useRicordato<string | null>(`${sezione}.filtro`, null)
  const filtro = filtroEsistente(filtroRicordato, anag)
  const [cercando, setCercando] = useRicordato(`${sezione}.cercando`, false)
  const [testo, setTesto] = useRicordato(`${sezione}.testo`, '')
  const [ricerca, setRicerca] = useState(testo)
  const prefVista = turni ? PREF.turniVistaCalendario : PREF.assistenzeVistaCalendario
  const [calendario, setCalendario] = useState(() => leggiBool(prefVista) ?? false)
  const [giorno, setGiorno] = useRicordato(`${sezione}.giorno`, () => new Date())
  const [menuFiltro, setMenuFiltro] = useState<HTMLElement | null>(null)

  // Una query ogni 300 ms al massimo, non a ogni tasto.
  useEffect(() => {
    const t = setTimeout(() => setRicerca(testo), 300)
    return () => clearTimeout(t)
  }, [testo])

  const filtroRicerca = cercando && !calendario ? ricerca : ''
  const caricamento = useCaricamento<(Turno | Assistenza)[]>(
    () =>
      turni
        ? getTurni(db, { associazioneId: filtro, ricerca: filtroRicerca })
        : getAssistenze(db, { associazioneId: filtro, ricerca: filtroRicerca }),
    [filtro, filtroRicerca],
  )

  function chiudiRicerca() {
    setCercando(false)
    setTesto('')
  }

  function cambiaVista() {
    // In calendario la ricerca non ha senso: i pallini mostrano tutto.
    if (!calendario && cercando) chiudiRicerca()
    setCalendario(!calendario)
    scriviPref(prefVista, !calendario)
  }

  const base = turni ? '/turni' : '/assistenze'
  const apri = (id: string) => void navigate(`${base}/${id}`)
  const { nomeTipologia } = anag
  const card = (e: Turno | Assistenza) =>
    turni ? (
      <CardTurno turno={e as Turno} nomeTipologia={nomeTipologia} onClick={() => apri(e.id)} />
    ) : (
      <CardAssistenza assistenza={e} onClick={() => apri(e.id)} />
    )

  const titolo = cercando ? (
    <InputBase
      autoFocus
      fullWidth
      placeholder={turni ? 'Cerca in orario, note, servizi...' : 'Cerca in orario e note...'}
      value={testo}
      onChange={(e) => setTesto(e.target.value)}
    />
  ) : turni ? (
    'Turni'
  ) : (
    'Assistenze'
  )

  const coloreFiltro = filtro ? (coloreDaHex(anag.associazione(filtro)?.colore) ?? COLORI.primario) : undefined
  const azioni = cercando ? (
    <>
      <Tooltip title="Chiudi ricerca">
        <IconButton onClick={chiudiRicerca}>
          <Close />
        </IconButton>
      </Tooltip>
      {azioniExtra}
    </>
  ) : (
    <>
      {!calendario && (
        <Tooltip title="Cerca">
          <IconButton onClick={() => setCercando(true)}>
            <Search />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title={calendario ? 'Vista elenco' : 'Vista calendario'}>
        <IconButton onClick={cambiaVista}>{calendario ? <ViewList /> : <CalendarMonth />}</IconButton>
      </Tooltip>
      {anag.associazioni.length > 0 && (
        <>
          {/* L'icona prende il colore dell'associazione filtrata: si vede quale filtro è attivo. */}
          <Tooltip title="Filtra per associazione">
            <IconButton onClick={(e) => setMenuFiltro(e.currentTarget)} sx={{ color: coloreFiltro }}>
              <FilterList />
            </IconButton>
          </Tooltip>
          <Menu anchorEl={menuFiltro} open={menuFiltro !== null} onClose={() => setMenuFiltro(null)}>
            <MenuItem
              selected={filtro === null}
              onClick={() => {
                setFiltro(null)
                setMenuFiltro(null)
              }}
            >
              Tutti
            </MenuItem>
            {anag.associazioni.map((a) => (
              <MenuItem
                key={a.id}
                selected={filtro === a.id}
                onClick={() => {
                  setFiltro(a.id)
                  setMenuFiltro(null)
                }}
              >
                {a.nome}
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
      {azioniExtra}
    </>
  )

  // Dal calendario il nuovo elemento parte dal giorno scelto.
  const nuovo = () => void navigate(`${base}/${turni ? 'nuovo' : 'nuova'}${calendario ? `?data=${dataIso(giorno)}` : ''}`)

  let contenuto: ReactNode
  if (caricamento.stato === 'caricamento') contenuto = <Caricamento />
  else if (caricamento.stato === 'errore') contenuto = <Errore errore={caricamento.errore} />
  else if (calendario) {
    contenuto = (
      <CalendarioMensile
        elementi={caricamento.dati}
        dataDi={(e) => e.data}
        coloreDi={(e) => coloreDaHex(e.associazione_colore)}
        chiave={(e) => e.id}
        renderElemento={card}
        etichettaConteggio={(n) =>
          turni ? (n === 1 ? '1 turno' : `${n} turni`) : n === 1 ? '1 assistenza' : `${n} assistenze`
        }
        testoVuoto={turni ? 'Nessun turno in questo giorno' : 'Nessuna assistenza in questo giorno'}
        giorno={giorno}
        onGiorno={setGiorno}
      />
    )
  } else if (caricamento.dati.length === 0) {
    const cercato = filtroRicerca.trim() !== ''
    contenuto = (
      <Vuoto
        icona={turni ? <CalendarTodayOutlined /> : <LocalHospitalOutlined />}
        titolo={cercato ? 'Nessun risultato' : turni ? 'Nessun turno' : 'Nessuna assistenza'}
        testo={
          cercato
            ? 'Prova con un altro termine di ricerca'
            : turni
              ? 'Tocca + per aggiungerne uno'
              : 'Tocca + per aggiungerne una'
        }
      />
    )
  } else {
    contenuto = <Box sx={{ pt: 1 }}>{caricamento.dati.map((e) => <Box key={e.id}>{card(e)}</Box>)}</Box>
  }

  return (
    <Pagina
      titolo={titolo}
      azioni={azioni}
      sotto={selettore}
      piena={calendario}
      fab={{ icona: <Add />, etichetta: turni ? 'Nuovo turno' : 'Nuova assistenza', onClick: nuovo }}
    >
      {contenuto}
    </Pagina>
  )
}

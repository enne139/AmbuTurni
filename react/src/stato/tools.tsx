import BadgeOutlined from '@mui/icons-material/BadgeOutlined'
import CampaignOutlined from '@mui/icons-material/CampaignOutlined'
import EventBusyOutlined from '@mui/icons-material/EventBusyOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import LocalHospitalOutlined from '@mui/icons-material/LocalHospitalOutlined'
import SchoolOutlined from '@mui/icons-material/SchoolOutlined'
import type { ReactNode } from 'react'
import { leggiListaStringhe, PREF, scriviPref } from '../utils/prefs'

// Catalogo dei tool, come lib/utils/tools_config.dart. Gli id finiscono
// nella preferenza dei tool attivi: cambiarli romperebbe la scelta già fatta.

export const TOOL = {
  materialiUsati: 'materiali_usati',
  pianoTurni: 'piano_turni',
  listaOspedali: 'lista_ospedali',
  repositoryFormazione: 'repository_formazione',
  archivioComunicati: 'archivio_comunicati',
  tessere: 'tessere',
} as const

export interface InfoTool {
  id: string
  titolo: string
  sottotitolo: string
  icona: ReactNode
  /** Percorso della schermata del tool. */
  percorso: string
  attivoDiDefault: boolean
}

export const TOOLS_DISPONIBILI: InfoTool[] = [
  {
    id: TOOL.materialiUsati,
    titolo: 'Materiali usati',
    sottotitolo: 'Segna i materiali usati da ripristinare',
    icona: <Inventory2Outlined />,
    percorso: '/tools/materiali-usati',
    attivoDiDefault: true,
  },
  {
    id: TOOL.pianoTurni,
    titolo: 'Piano turni',
    sottotitolo: 'Equipaggi e buchi dal foglio Google dei turni',
    icona: <EventBusyOutlined />,
    percorso: '/piano-turni',
    attivoDiDefault: true,
  },
  {
    id: TOOL.listaOspedali,
    titolo: 'Lista ospedali',
    sottotitolo: 'Cerca, indirizzo, naviga e mappa degli ospedali',
    icona: <LocalHospitalOutlined />,
    percorso: '/tools/ospedali',
    attivoDiDefault: true,
  },
  {
    id: TOOL.repositoryFormazione,
    titolo: 'Repository formazione',
    sottotitolo: "Apri i materiali di formazione dell'associazione",
    icona: <SchoolOutlined />,
    percorso: '/tools/formazione',
    attivoDiDefault: true,
  },
  {
    id: TOOL.archivioComunicati,
    titolo: 'Archivio comunicati',
    sottotitolo: "Comunicati e avvisi dell'associazione (richiede login)",
    icona: <CampaignOutlined />,
    percorso: '/tools/comunicati',
    attivoDiDefault: true,
  },
  {
    id: TOOL.tessere,
    titolo: 'Tessere',
    sottotitolo: 'Codici a barre e QR da mostrare al lettore',
    icona: <BadgeOutlined />,
    percorso: '/tools/tessere',
    attivoDiDefault: true,
  },
]

const ordinata = (l: Iterable<string>) => [...l].sort().join('\n')

/**
 * Tool attivi, con le regole di ToolsProvider.carica: senza preferenza
 * valgono i default; un tool mai proposto prima su questo dispositivo
 * (aggiunto in un aggiornamento) prende il suo default invece di restare
 * spento. Salva lo stato risolto solo se è cambiato.
 */
export function caricaToolsAttivi(): Set<string> {
  const salvati = leggiListaStringhe(PREF.toolsAttivi)
  const conosciuti = new Set(leggiListaStringhe(PREF.toolsConosciuti) ?? [])
  let attivi: Set<string>
  if (salvati === null) {
    attivi = new Set(TOOLS_DISPONIBILI.filter((t) => t.attivoDiDefault).map((t) => t.id))
  } else {
    attivi = new Set(salvati)
    for (const t of TOOLS_DISPONIBILI) if (!conosciuti.has(t.id) && t.attivoDiDefault) attivi.add(t.id)
  }
  if (ordinata(attivi) !== ordinata(salvati ?? [])) scriviPref(PREF.toolsAttivi, [...attivi])
  const tutti = TOOLS_DISPONIBILI.map((t) => t.id)
  if (ordinata(tutti) !== ordinata(conosciuti)) scriviPref(PREF.toolsConosciuti, tutti)
  return attivi
}

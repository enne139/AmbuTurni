import AccessTime from '@mui/icons-material/AccessTime'
import ArrowDropDownCircleOutlined from '@mui/icons-material/ArrowDropDownCircleOutlined'
import Checklist from '@mui/icons-material/Checklist'
import ManageSearch from '@mui/icons-material/ManageSearch'
import PaletteOutlined from '@mui/icons-material/PaletteOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlined'
import PinOutlined from '@mui/icons-material/PinOutlined'
import ShortText from '@mui/icons-material/ShortText'
import TableRowsOutlined from '@mui/icons-material/TableRowsOutlined'
import { TIPO } from '../../dati/campi'

// Icone dei tipi di campo, in comune fra elenco dei campi e modulo.

/** Icona del tipo di campo, nell'elenco e nella scelta del tipo. */
export function IconaTipo({ tipo }: { tipo: string }) {
  switch (tipo) {
    case TIPO.tendina: return <ArrowDropDownCircleOutlined />
    case TIPO.colori: return <PaletteOutlined />
    case TIPO.numero: return <PinOutlined />
    case TIPO.orario: return <AccessTime />
    case TIPO.combo: return <Checklist />
    case TIPO.comboRicerca: return <ManageSearch />
    case TIPO.tabellaOrari: return <TableRowsOutlined />
    case TIPO.sessoEta: return <PersonOutline />
    default: return <ShortText />
  }
}

import Add from '@mui/icons-material/Add'
import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined'
import IosShare from '@mui/icons-material/IosShare'
import MoreVert from '@mui/icons-material/MoreVert'
import {
  Box,
  Card,
  CardActionArea,
  IconButton,
  Menu,
  MenuItem,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { esportaCampiServizio, importaCampiServizio } from '../../backup/campiCondivisi'
import { PallinoColore } from '../../componenti/CampiServizio'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Pagina } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { campoSpeciale, nomeTipoCampo, TIPO, tipoConOpzioni, type CampoServizio } from '../../dati/campi'
import { useDati } from '../../dati/DatiContext'
import {
  contaServiziConCampo,
  deleteCampoServizio,
  setCampoServizioVisibile,
  spostaCampoServizio,
} from '../../dati/helpers'
import { PALETTE } from '../../tema'
import { salvaFile, scegliFile } from '../../utils/file'
import { IconaTipo } from './IconaTipo'

// Impostazioni → Campi dei servizi (campi_servizio_screen.dart): i campi in
// più del modulo di ogni servizio. L'elenco viene dalle anagrafiche, così
// modulo e dettaglio vedono subito ogni modifica fatta qui.

export default function CampiServizio() {
  const anag = useAnagrafiche()
  const campi = anag.campiServizio
  const navigate = useNavigate()
  const { datiCambiati } = useDati()
  const { conferma, avvisa } = useDialoghi()

  async function esegui(f: () => Promise<void>) {
    try {
      await f()
    } catch (e) {
      avvisa(`Errore: ${messaggio(e)}`)
    } finally {
      datiCambiati()
    }
  }

  async function importa() {
    const testo = await scegliFile()
    if (testo === null) return
    try {
      avvisa(await importaCampiServizio(db, testo, PALETTE))
    } catch (e) {
      avvisa(`Errore import: ${messaggio(e)}`)
    }
    datiCambiati()
  }

  /** Dice quanti servizi usano il campo prima di toglierlo da tutti. */
  async function elimina(campo: CampoServizio) {
    let n: number
    try {
      n = await contaServiziConCampo(db, campo.id)
    } catch (e) {
      // Prima l'errore spariva: il tocco su Elimina non faceva niente.
      avvisa(`Errore: ${messaggio(e)}`)
      return
    }
    const testo =
      n === 0
        ? 'Nessun servizio ha un valore in questo campo.'
        : n === 1
          ? 'Un servizio ha un valore in questo campo: verrà tolto.'
          : `${n} servizi hanno un valore in questo campo: verrà tolto da tutti.`
    if (await conferma({ titolo: `Eliminare «${campo.nome}»?`, testo, conferma: 'Elimina', pericolo: true })) {
      await esegui(() => deleteCampoServizio(db, campo.id))
    }
  }

  return (
    <Pagina
      titolo="Campi dei servizi"
      indietro="/impostazioni"
      azioni={
        <>
          {/* Condividere la lista con un file: un'altra persona la importa unendola alla sua. */}
          <Tooltip title="Esporta la lista">
            <IconButton
              onClick={async () => {
                try {
                  const { contenuto, nome } = await esportaCampiServizio(db)
                  salvaFile(contenuto, nome)
                  avvisa('Lista dei campi esportata.')
                } catch (e) {
                  avvisa(`Errore export: ${messaggio(e)}`)
                }
              }}
            >
              <IosShare />
            </IconButton>
          </Tooltip>
          <Tooltip title="Importa una lista">
            <IconButton onClick={importa}>
              <FileDownloadOutlined />
            </IconButton>
          </Tooltip>
        </>
      }
      fab={{ icona: <Add />, etichetta: 'Nuovo campo', onClick: () => void navigate('/impostazioni/campi/nuovo') }}
    >
      <Box sx={{ pt: 1.5, pb: 12 }}>
        <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1.5 }}>
          Campi in più nel modulo di ogni servizio, sotto la descrizione. Quelli nascosti non compaiono nel modulo e nel
          dettaglio, ma i valori già salvati restano.
        </Typography>
        {campi.length === 0 && (
          <Typography color="text.disabled" sx={{ textAlign: 'center', py: 3 }}>
            Nessun campo: aggiungine uno con "Nuovo campo".
          </Typography>
        )}
        {campi.map((campo, i) => (
          <CardCampo
            key={campo.id}
            campo={campo}
            apri={() => void navigate(`/impostazioni/campi/${campo.id}`)}
            onVisibile={(v) => void esegui(() => setCampoServizioVisibile(db, campo.id, v))}
            onSu={i > 0 ? () => void esegui(() => spostaCampoServizio(db, i, i - 1)) : undefined}
            onGiu={i < campi.length - 1 ? () => void esegui(() => spostaCampoServizio(db, i, i + 1)) : undefined}
            onElimina={() => void elimina(campo)}
          />
        ))}
      </Box>
    </Pagina>
  )
}

function CardCampo(p: {
  campo: CampoServizio
  apri: () => void
  onVisibile: (v: boolean) => void
  onSu?: () => void
  onGiu?: () => void
  onElimina: () => void
}) {
  const { campo } = p
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  // Un campo nascosto resta in elenco ma attenuato, come un'opzione spenta.
  const opacita = campo.visibile ? 1 : 0.5
  return (
    <Card sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
      <CardActionArea onClick={p.apri} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pl: 1.5, py: 1, flexGrow: 1, minWidth: 0 }}>
        <Box sx={{ color: 'text.secondary', display: 'flex', opacity: opacita }}><IconaTipo tipo={campo.tipo} /></Box>
        <Box sx={{ flexGrow: 1, minWidth: 0, opacity: opacita }}>
          <Typography sx={{ fontWeight: 600 }}>{campo.nome}</Typography>
          <Anteprima campo={campo} />
        </Box>
      </CardActionArea>
      <Switch checked={campo.visibile} onChange={(e) => p.onVisibile(e.target.checked)} />
      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
        <Tooltip title="Sposta su">
          <span>
            <IconButton size="small" disabled={!p.onSu} onClick={p.onSu} aria-label="Sposta su">
              <ArrowUpward sx={{ fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Sposta giù">
          <span>
            <IconButton size="small" disabled={!p.onGiu} onClick={p.onGiu} aria-label="Sposta giù">
              <ArrowDownward sx={{ fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
      <IconButton onClick={(e) => setMenu(e.currentTarget)} sx={{ color: 'text.secondary' }} aria-label="Altro">
        <MoreVert sx={{ fontSize: 20 }} />
      </IconButton>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setMenu(null)
            p.apri()
          }}
        >
          Modifica
        </MenuItem>
        {/* Lo speciale non si elimina: per toglierlo dal modulo si nasconde. */}
        {!campoSpeciale(campo) && (
          <MenuItem
            sx={{ color: 'primary.main' }}
            onClick={() => {
              setMenu(null)
              p.onElimina()
            }}
          >
            Elimina
          </MenuItem>
        )}
      </Menu>
    </Card>
  )
}

/** Tipo e valori possibili ("Tendina · M, F, A"), coi pallini per i colori. */
function Anteprima({ campo }: { campo: CampoServizio }) {
  const stile = { color: 'text.secondary', fontSize: 12 }
  const nascosto = campo.visibile ? '' : ' · nascosto'
  if (campo.tipo === TIPO.colori) {
    return (
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.75 }}>
        <Typography sx={stile}>Colori ·</Typography>
        {campo.opzioni.map((o) => (
          <Box key={o.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
            <PallinoColore colore={o.colore} dimensione={10} />
            <Typography sx={stile}>{o.nome}</Typography>
          </Box>
        ))}
        {!campo.visibile && <Typography sx={stile}>nascosto</Typography>}
      </Box>
    )
  }
  if (campoSpeciale(campo)) {
    return (
      <Typography sx={stile}>
        Speciale · sesso ({campo.opzioni.map((o) => o.nome).join(', ')}) ed età affiancati{nascosto}
      </Typography>
    )
  }
  // Con elenchi lunghi i nomi non ci starebbero: oltre sei valori solo quanti sono.
  const valori =
    !tipoConOpzioni(campo.tipo) || campo.opzioni.length === 0
      ? ''
      : campo.opzioni.length > 6
        ? ` · ${campo.opzioni.length} valori`
        : ` · ${campo.opzioni.map((o) => o.nome).join(', ')}`
  return (
    <Typography sx={stile}>
      {nomeTipoCampo(campo.tipo)}
      {valori}
      {nascosto}
    </Typography>
  )
}

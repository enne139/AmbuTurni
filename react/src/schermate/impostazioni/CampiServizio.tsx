import AccessTime from '@mui/icons-material/AccessTime'
import Add from '@mui/icons-material/Add'
import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowDropDownCircleOutlined from '@mui/icons-material/ArrowDropDownCircleOutlined'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import Check from '@mui/icons-material/Check'
import Checklist from '@mui/icons-material/Checklist'
import Close from '@mui/icons-material/Close'
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined'
import IosShare from '@mui/icons-material/IosShare'
import ManageSearch from '@mui/icons-material/ManageSearch'
import MoreVert from '@mui/icons-material/MoreVert'
import PaletteOutlined from '@mui/icons-material/PaletteOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlined'
import PinOutlined from '@mui/icons-material/PinOutlined'
import ShortText from '@mui/icons-material/ShortText'
import TableRowsOutlined from '@mui/icons-material/TableRowsOutlined'
import {
  Box,
  Button,
  ButtonBase,
  Card,
  CardActionArea,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { esportaCampiServizio, importaCampiServizio } from '../../backup/campiCondivisi'
import { PallinoColore } from '../../componenti/CampiServizio'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Pagina, useIndietro } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { campoSpeciale, nomeTipoCampo, TIPI_CAMPO, TIPO, tipoConOpzioni, type CampoServizio } from '../../dati/campi'
import { useDati } from '../../dati/DatiContext'
import {
  contaServiziConCampo,
  contaValoriNonPiuValidi,
  deleteCampoServizio,
  nuovoId,
  saveCampoServizio,
  setCampoServizioVisibile,
  spostaCampoServizio,
} from '../../dati/helpers'
import { COLORI, PALETTE } from '../../tema'
import { salvaFile, scegliFile } from '../../utils/file'

// Impostazioni → Campi dei servizi (campi_servizio_screen.dart): i campi in
// più del modulo di ogni servizio. L'elenco viene dalle anagrafiche, così
// modulo e dettaglio vedono subito ogni modifica fatta qui.

function iconaTipo(tipo: string): ReactNode {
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
    const n = await contaServiziConCampo(db, campo.id)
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
        <Box sx={{ color: 'text.secondary', display: 'flex', opacity: opacita }}>{iconaTipo(campo.tipo)}</Box>
        <Box sx={{ flexGrow: 1, minWidth: 0, opacity: opacita }}>
          <Typography sx={{ fontWeight: 600 }}>{campo.nome}</Typography>
          <Anteprima campo={campo} />
        </Box>
      </CardActionArea>
      <Switch checked={campo.visibile} onChange={(e) => p.onVisibile(e.target.checked)} />
      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
        <Tooltip title="Sposta su">
          <span>
            <IconButton size="small" disabled={!p.onSu} onClick={p.onSu}>
              <ArrowUpward sx={{ fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Sposta giù">
          <span>
            <IconButton size="small" disabled={!p.onGiu} onClick={p.onGiu}>
              <ArrowDownward sx={{ fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
      <IconButton onClick={(e) => setMenu(e.currentTarget)} sx={{ color: 'text.secondary' }}>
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

const SPIEGAZIONI: Record<string, string> = {
  [TIPO.sessoEta]: 'Campo speciale: sesso ed età sulla stessa riga del servizio. Non si elimina: se non serve, nascondilo.',
  [TIPO.tendina]: 'Si sceglie un valore da un menu a tendina.',
  [TIPO.colori]: "Si sceglie un valore tra quelli dell'elenco, ognuno col suo colore.",
  [TIPO.numero]: "Si scrive un numero, per esempio un'età.",
  [TIPO.orario]: "Si sceglie un'ora con l'orologio, per esempio 14:30.",
  [TIPO.combo]: "Si possono scegliere più valori dell'elenco insieme.",
  [TIPO.comboRicerca]: 'Come la combo box, ma i valori si cercano scrivendo: comoda con elenchi lunghi.',
  [TIPO.tabellaOrari]:
    "Una tabella con una riga per voce (es. Chiamata, Arrivo sul posto, Partenza) e accanto l'ora, scelta con l'orologio.",
}

/** Un valore dell'elenco mentre lo si modifica: l'id resta quello salvato, i servizi puntano a quello. */
interface OpzioneInModifica {
  id: string
  nome: string
  colore: string | null
}

/** Pagina di creazione o modifica di un campo (/impostazioni/campi/nuovo o /:id). */
export function FormCampo() {
  const { id } = useParams()
  const anag = useAnagrafiche()
  // Prima che le anagrafiche siano caricate non si sa ancora se il campo esiste.
  if (!anag.caricato) return <Pagina titolo={id === undefined ? 'Nuovo campo' : 'Modifica campo'} indietro="/impostazioni/campi"><Caricamento /></Pagina>
  const campo = id === undefined ? null : (anag.campiServizio.find((c) => c.id === id) ?? null)
  if (id !== undefined && !campo) {
    return (
      <Pagina titolo="Modifica campo" indietro="/impostazioni/campi">
        <Typography color="text.secondary" sx={{ p: 2 }}>
          Campo non trovato.
        </Typography>
      </Pagina>
    )
  }
  return <ModuloCampo key={id ?? 'nuovo'} campo={campo} />
}

function ModuloCampo({ campo }: { campo: CampoServizio | null }) {
  const anag = useAnagrafiche()
  const { datiCambiati } = useDati()
  const { conferma, avvisa } = useDialoghi()
  const torna = useIndietro('/impostazioni/campi')
  const [nome, setNome] = useState(campo?.nome ?? '')
  const [tipo, setTipo] = useState(campo?.tipo ?? TIPO.tendina)
  const [visibile, setVisibile] = useState(campo?.visibile ?? true)
  // I valori restano anche passando a testo o numero: tornando a tendina o
  // colori prima di salvare si ritrovano. Si salvano solo per i tipi che li usano.
  const [opzioni, setOpzioni] = useState<OpzioneInModifica[]>(() =>
    campo && campo.opzioni.length
      ? campo.opzioni.map((o) => ({ id: o.id, nome: o.nome, colore: o.colore ?? null }))
      : [{ id: nuovoId(), nome: '', colore: tipo === TIPO.colori ? PALETTE[0] : null }],
  )
  const [salvando, setSalvando] = useState(false)
  const [sceltaColore, setSceltaColore] = useState<string | null>(null)
  // Lo speciale ha nome e tipo fissi: se ne cambiano solo visibilità e valori del sesso.
  const speciale = tipo === TIPO.sessoEta
  const conOpzioni = tipoConOpzioni(tipo)

  /** Primo colore della palette non usato, così ogni valore nuovo ne ha uno diverso. */
  const coloreLibero = (lista: OpzioneInModifica[]) => {
    const usati = new Set(lista.map((o) => o.colore))
    return PALETTE.find((c) => !usati.has(c)) ?? PALETTE[0]
  }
  const cambiaOpzione = (oid: string, modifica: Partial<OpzioneInModifica>) =>
    setOpzioni((l) => l.map((o) => (o.id === oid ? { ...o, ...modifica } : o)))

  /** Passando a "Colori" i valori senza colore ne ricevono uno: tendina e colori hanno gli stessi id. */
  function cambiaTipo(t: string) {
    setTipo(t)
    if (t === TIPO.colori) {
      setOpzioni((l) => {
        const nuova: OpzioneInModifica[] = []
        for (const o of l) nuova.push(o.colore ? o : { ...o, colore: coloreLibero([...nuova, ...l]) })
        return nuova
      })
    }
  }

  async function salva() {
    const nomeFinale = speciale && campo ? campo.nome : nome.trim()
    if (!nomeFinale) return avvisa('Scrivi il nome del campo')
    if (anag.campiServizio.some((c) => c.id !== campo?.id && c.nome.toLowerCase() === nomeFinale.toLowerCase())) {
      return avvisa(`Esiste già un campo «${nomeFinale}»`)
    }
    const valori: CampoServizio['opzioni'] = []
    if (conOpzioni) {
      const visti = new Set<string>()
      for (const o of opzioni) {
        const n = o.nome.trim()
        if (!n) continue // righe lasciate vuote: si ignorano
        if (visti.has(n.toLowerCase())) return avvisa(`Il valore «${n}» c'è due volte`)
        visti.add(n.toLowerCase())
        valori.push({ id: o.id, nome: n, colore: tipo === TIPO.colori ? (o.colore ?? PALETTE[0]) : null })
      }
      if (valori.length === 0) return avvisa(tipo === TIPO.tabellaOrari ? 'Aggiungi almeno una riga' : 'Aggiungi almeno un valore')
    }
    const nuovo: CampoServizio = { id: campo?.id ?? nuovoId(), nome: nomeFinale, tipo, opzioni: valori, visibile, ordine: campo?.ordine ?? 0 }

    // In modifica: se dei servizi perdono il valore lo si dice prima, con quanti sono.
    if (campo) {
      const n = await contaValoriNonPiuValidi(db, nuovo)
      if (n > 0) {
        const quanti = n === 1 ? 'un servizio' : `${n} servizi`
        const ok = await conferma({
          titolo: 'Togliere dei valori?',
          testo:
            campo.tipo !== nuovo.tipo
              ? `Cambiando il tipo, il valore di «${nomeFinale}» viene tolto da ${quanti}.`
              : `Hai tolto dall'elenco un valore usato da ${quanti}: verrà tolto anche da lì.`,
          conferma: 'Salva',
          pericolo: true,
        })
        if (!ok) return
      }
    }
    setSalvando(true)
    try {
      await saveCampoServizio(db, nuovo)
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  const etichetta = (t: string) => (
    <Typography color="primary" sx={{ fontWeight: 600, fontSize: 13, mb: 1 }}>
      {t}
    </Typography>
  )
  return (
    <Pagina
      titolo={campo ? 'Modifica campo' : 'Nuovo campo'}
      indietro="/impostazioni/campi"
      azioni={
        salvando ? (
          <CircularProgress size={20} sx={{ mx: 1.5 }} />
        ) : (
          <Tooltip title="Salva">
            <IconButton onClick={() => void salva()}>
              <Check />
            </IconButton>
          </Tooltip>
        )
      }
    >
      <Box sx={{ py: 2, maxWidth: 640 }}>
        {etichetta('Nome')}
        {speciale && campo ? (
          <Typography sx={{ fontSize: 16 }}>{campo.nome}</Typography>
        ) : (
          <TextField
            placeholder="es. Patologie"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            slotProps={{ htmlInput: { autoCapitalize: 'sentences' } }}
          />
        )}
        <Box sx={{ height: 20 }} />
        {etichetta('Tipo')}
        {speciale ? (
          <Typography sx={{ fontSize: 16 }}>{nomeTipoCampo(tipo)}</Typography>
        ) : (
          // Chip che vanno a capo: con otto tipi dei segmenti non ci starebbero in un telefono.
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {TIPI_CAMPO.map((t) => (
              <Chip
                key={t}
                label={nomeTipoCampo(t)}
                icon={<Box sx={{ display: 'flex', '& svg': { fontSize: 18 } }}>{iconaTipo(t)}</Box>}
                variant={tipo === t ? 'filled' : 'outlined'}
                onClick={() => cambiaTipo(t)}
                sx={tipo === t ? { bgcolor: alpha(COLORI.primario, 0.25) } : undefined}
              />
            ))}
          </Box>
        )}
        <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.75 }}>
          {SPIEGAZIONI[tipo] ?? 'Si scrive un testo libero.'}
        </Typography>
        <ButtonBase onClick={() => setVisibile(!visibile)} sx={{ width: '100%', textAlign: 'left', display: 'flex', gap: 1.5, py: 1.5 }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography>Mostra nel servizio</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              Se lo nascondi non compare nel modulo e nel dettaglio, ma i valori già salvati restano.
            </Typography>
          </Box>
          <Switch checked={visibile} tabIndex={-1} />
        </ButtonBase>
        {conOpzioni && (
          <Box sx={{ mt: 1.5 }}>
            {etichetta(speciale ? 'Valori del sesso' : tipo === TIPO.tabellaOrari ? 'Righe della tabella' : 'Valori')}
            {opzioni.map((o, i) => (
              <Box key={o.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                {tipo === TIPO.colori && (
                  <IconButton size="small" onClick={() => setSceltaColore(o.id)} aria-label="Colore">
                    <PallinoColore colore={o.colore} dimensione={28} />
                  </IconButton>
                )}
                <TextField
                  placeholder={tipo === TIPO.tabellaOrari ? `Riga ${i + 1}` : `Valore ${i + 1}`}
                  value={o.nome}
                  onChange={(e) => cambiaOpzione(o.id, { nome: e.target.value })}
                  slotProps={{ htmlInput: { autoCapitalize: 'sentences' } }}
                />
                <Tooltip title="Togli valore">
                  <span>
                    <IconButton
                      disabled={opzioni.length <= 1}
                      onClick={() => setOpzioni((l) => l.filter((x) => x.id !== o.id))}
                      sx={{ color: 'text.secondary' }}
                    >
                      <Close />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            ))}
            <Button
              startIcon={<Add />}
              onClick={() =>
                setOpzioni((l) => [...l, { id: nuovoId(), nome: '', colore: tipo === TIPO.colori ? coloreLibero(l) : null }])
              }
            >
              {tipo === TIPO.tabellaOrari ? 'Aggiungi riga' : 'Aggiungi valore'}
            </Button>
          </Box>
        )}
      </Box>
      <Dialog open={sceltaColore !== null} onClose={() => setSceltaColore(null)}>
        <DialogTitle>Colore</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, maxWidth: 300 }}>
          {PALETTE.map((hex) => {
            const sel = opzioni.find((o) => o.id === sceltaColore)?.colore === hex
            return (
              <ButtonBase
                key={hex}
                onClick={() => {
                  if (sceltaColore) cambiaOpzione(sceltaColore, { colore: hex })
                  setSceltaColore(null)
                }}
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  bgcolor: hex,
                  border: sel ? 3 : 0,
                  borderColor: 'text.primary',
                  color: 'text.primary',
                }}
              >
                {sel && <Check sx={{ fontSize: 18 }} />}
              </ButtonBase>
            )
          })}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSceltaColore(null)}>Annulla</Button>
        </DialogActions>
      </Dialog>
    </Pagina>
  )
}

import Clear from '@mui/icons-material/Clear'
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined'
import Refresh from '@mui/icons-material/Refresh'
import Search from '@mui/icons-material/Search'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import WifiOff from '@mui/icons-material/WifiOff'
import { Box, Button, Card, CardActionArea, Chip, CircularProgress, IconButton, InputAdornment, TextField, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessoRichiesto } from '../../componenti/Accesso'
import { useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Pagina } from '../../componenti/Pagina'
import { useStatoApp } from '../../stato/StatoApp'
import { COLORI } from '../../tema'
import { Backend, messaggioErroreBackend, NonAutorizzato } from '../../utils/backend'
import { filtraComunicati, raggruppaPerMese, tagsDi, tuttiTag, dimensioneLeggibile, type Comunicato } from '../../utils/comunicati'
import { salvaFile } from '../../utils/file'
import { formatData } from '../../utils/format'
import { Messaggio } from './Formazione'

// Tool "Archivio comunicati" (archivio_comunicati_screen.dart): i PDF
// caricati dall'admin sul backend. Contenuto riservato, sempre online.

export default function Comunicati() {
  return (
    <Pagina titolo="Archivio comunicati" indietro="/tools" piena>
      <AccessoRichiesto>{(token) => <Contenuto token={token} />}</AccessoRichiesto>
    </Pagina>
  )
}

type Stato = { stato: 'caricamento' } | { stato: 'errore'; errore: string } | { stato: 'pronto'; lista: Comunicato[] }

const testo = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

function Contenuto({ token }: { token: string }) {
  const { logout } = useStatoApp()
  const { avvisa } = useDialoghi()
  const [stato, setStato] = useState<Stato>({ stato: 'caricamento' })
  // Ricerca e tag non si ricordano: la lista è piccola e cambia di rado.
  const [ricerca, setRicerca] = useState('')
  const [scelti, setScelti] = useState<Set<string>>(new Set())
  const [aprendo, setAprendo] = useState<string | null>(null)

  // Numero dell'ultima richiesta: una risposta superata non vince sulla nuova.
  const ultima = useRef(0)
  const carica = useCallback(async () => {
    const richiesta = ++ultima.current
    setStato({ stato: 'caricamento' })
    try {
      const lista = await new Backend().getComunicati(token)
      if (richiesta === ultima.current) setStato({ stato: 'pronto', lista })
    } catch (e) {
      if (richiesta !== ultima.current) return
      if (e instanceof NonAutorizzato) logout()
      else setStato({ stato: 'errore', errore: messaggioErroreBackend(e) })
    }
  }, [token, logout])
  useEffect(() => {
    void carica()
  }, [carica])

  /**
   * Apre il PDF in una nuova scheda. La scheda va aperta subito, ancora
   * dentro il tocco: dopo il download il browser la bloccherebbe come popup.
   * Se la blocca comunque, il file si scarica.
   */
  async function apri(c: Comunicato) {
    const id = testo(c.id)
    if (!id) return
    const nome = testo(c.fileName) ?? `${id}.pdf`
    const scheda = window.open('', '_blank')
    setAprendo(id)
    try {
      const blob = await new Backend().getComunicatoFile(token, id)
      const pdf = new Blob([blob], { type: 'application/pdf' })
      if (scheda) {
        const url = URL.createObjectURL(pdf)
        scheda.location.href = url
        // L'indirizzo serve finché la scheda lo carica; poi si libera.
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } else salvaFile(pdf, nome, 'application/pdf')
    } catch (e) {
      scheda?.close()
      if (e instanceof NonAutorizzato) logout()
      else avvisa(`Errore: ${messaggioErroreBackend(e)}`)
    } finally {
      setAprendo(null)
    }
  }

  if (stato.stato === 'caricamento') {
    return <Caricamento alCentro />
  }
  if (stato.stato === 'errore') {
    return (
      <Messaggio icona={<WifiOff />} testo={`Impossibile contattare il server condiviso.\n${stato.errore}`}>
        <Button variant="outlined" onClick={() => void carica()}>
          Riprova
        </Button>
      </Messaggio>
    )
  }

  // I tag vengono dall'elenco intero, non da quello filtrato: altrimenti
  // sceglierne uno farebbe sparire gli altri e non si potrebbe allargare.
  const tag = tuttiTag(stato.lista)
  const filtrati = filtraComunicati(stato.lista, ricerca, scelti)
  const gruppi = [...raggruppaPerMese(filtrati)]
  return (
    <Box sx={{ px: 2, pb: 2 }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', pt: 1.5 }}>
        <TextField
          placeholder="Cerca per nome file o titolo..."
          value={ricerca}
          onChange={(e) => setRicerca(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
              endAdornment: ricerca ? (
                <IconButton onClick={() => setRicerca('')} aria-label="Cancella">
                  <Clear />
                </IconButton>
              ) : undefined,
            },
          }}
        />
        {/* Al posto del trascina-per-aggiornare di Flutter. */}
        <Tooltip title="Aggiorna">
          <IconButton onClick={() => void carica()}>
            <Refresh />
          </IconButton>
        </Tooltip>
      </Box>
      {tag.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pt: 1.25 }}>
          {tag.map((t) => {
            const sel = scelti.has(t)
            return (
              <Chip
                aria-pressed={sel}
                key={t}
                label={t}
                variant={sel ? 'filled' : 'outlined'}
                onClick={() =>
                  setScelti((s) => {
                    const nuovo = new Set(s)
                    if (sel) nuovo.delete(t)
                    else nuovo.add(t)
                    return nuovo
                  })
                }
                sx={{ flexShrink: 0, ...(sel ? { bgcolor: alpha(COLORI.primario, 0.25), color: 'primary.main' } : {}) }}
              />
            )
          })}
        </Box>
      )}
      {filtrati.length === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center', pt: 10 }}>
          {stato.lista.length === 0 ? 'Nessun comunicato disponibile al momento.' : 'Nessun comunicato corrisponde alla ricerca.'}
        </Typography>
      ) : (
        gruppi.map(([mese, lista]) => (
          <Box key={mese}>
            <Typography color="primary" sx={{ fontWeight: 600, fontSize: 13, px: 0.5, pt: 2, pb: 0.5 }}>
              {mese} ({lista.length})
            </Typography>
            {lista.map((c) => (
              <CardComunicato key={String(c.id)} comunicato={c} aprendo={aprendo === c.id} onApri={() => void apri(c)} />
            ))}
          </Box>
        ))
      )}
    </Box>
  )
}

function CardComunicato({ comunicato: c, aprendo, onApri }: { comunicato: Comunicato; aprendo: boolean; onApri: () => void }) {
  // Il nome del file resta il titolo quando l'admin non ne ha scritto uno.
  const nomeFile = testo(c.fileName) ?? ''
  const titolo = testo(c.titolo)
  const descrizione = testo(c.descrizione)
  const tags = tagsDi(c)
  const piccolo = { color: 'text.secondary', fontSize: 12 }
  return (
    <Card sx={{ mb: 1 }}>
      <CardActionArea disabled={aprendo} onClick={onApri} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, p: 1.5 }}>
        <PictureAsPdfOutlined color="primary" sx={{ mt: 0.25 }} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ wordBreak: 'break-word' }}>{titolo ?? nomeFile}</Typography>
          {titolo && <Typography sx={{ ...piccolo, wordBreak: 'break-all' }}>{nomeFile}</Typography>}
          <Typography sx={piccolo}>
            {formatData(testo(c.createdAt))} · {dimensioneLeggibile(c.fileSize)}
          </Typography>
          {descrizione && (
            <Typography color="text.secondary" sx={{ mt: 0.5, fontSize: 14 }}>
              {descrizione}
            </Typography>
          )}
          {tags.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.75 }}>
              {tags.map((t) => (
                <Chip key={t} label={t} size="small" sx={{ fontSize: 11, height: 22, bgcolor: alpha(COLORI.primario, 0.15) }} />
              ))}
            </Box>
          )}
        </Box>
        {aprendo ? <CircularProgress size={20} /> : <VisibilityOutlined />}
      </CardActionArea>
    </Card>
  )
}

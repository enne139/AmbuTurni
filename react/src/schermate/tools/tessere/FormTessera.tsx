import QrCodeScanner from '@mui/icons-material/QrCodeScanner'
import { Box, Button, MenuItem, Stack, TextField } from '@mui/material'
import { useState } from 'react'
import { useParams } from 'react-router'
import { messaggio, useDialoghi } from '../../../componenti/Dialoghi'
import { Caricamento, Pagina, useIndietro } from '../../../componenti/Pagina'
import { db } from '../../../db/client'
import { useCaricamento, useDati } from '../../../dati/DatiContext'
import { getTessere, nuovoId, saveTessera } from '../../../dati/helpers'
import type { Tessera } from '../../../dati/modelli'
import { etichettaTipoTessera, TIPI_TESSERA, TIPO_TESSERA, valoreValidoPerTipo } from '../../../utils/tessere'
import { Scansione, scansionePossibile } from './Scansione'

// Modulo di una tessera (tessera_form.dart).

export default function FormTessera() {
  const { id } = useParams()
  const caricamento = useCaricamento(async () => (id ? ((await getTessere(db)).find((t) => t.id === id) ?? null) : null), [id])
  const titolo = id ? 'Modifica tessera' : 'Nuova tessera'
  if (caricamento.stato === 'caricamento') {
    return (
      <Pagina titolo={titolo} indietro="/tools/tessere">
        <Caricamento />
      </Pagina>
    )
  }
  return <Modulo key={id ?? 'nuova'} titolo={titolo} tessera={caricamento.stato === 'pronto' ? caricamento.dati : null} />
}

function Modulo({ titolo, tessera }: { titolo: string; tessera: Tessera | null }) {
  const torna = useIndietro('/tools/tessere')
  const { datiCambiati } = useDati()
  const { avvisa } = useDialoghi()
  const [nome, setNome] = useState(tessera?.nome ?? '')
  const [valore, setValore] = useState(tessera?.valore ?? '')
  const [tipo, setTipo] = useState<string>(tessera?.tipo ?? TIPO_TESSERA.code128)
  const [note, setNote] = useState(tessera?.note ?? '')
  const [provato, setProvato] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [scansione, setScansione] = useState(false)

  const erroreNome = !nome.trim() ? 'Dai un nome alla tessera' : null
  const erroreValore = !valore.trim()
    ? 'Inserisci o scansiona il codice'
    : !valoreValidoPerTipo(tipo, valore.trim())
      ? `${etichettaTipoTessera(tipo)} non va con questo codice`
      : null

  async function salva() {
    setProvato(true)
    if (erroreNome || erroreValore) return
    setSalvando(true)
    try {
      await saveTessera(db, { id: tessera?.id ?? nuovoId(), nome: nome.trim(), valore: valore.trim(), tipo, note: note.trim() || null })
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  return (
    <Pagina titolo={titolo} indietro="/tools/tessere">
      <Stack spacing={2} sx={{ py: 2, maxWidth: 640 }}>
        <TextField
          label="Nome"
          placeholder="es. Tessera biblioteca"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          error={provato && erroreNome !== null}
          helperText={provato ? erroreNome : undefined}
        />
        {/* Solo dove il browser ha la fotocamera: il lettore dei codici c'è sempre (rilevatoreCodici.ts). */}
        {scansionePossibile() && (
          <Button variant="outlined" startIcon={<QrCodeScanner />} disabled={salvando} onClick={() => setScansione(true)}>
            Scansiona il codice
          </Button>
        )}
        <TextField
          label="Codice"
          placeholder="il contenuto del codice"
          value={valore}
          onChange={(e) => setValore(e.target.value)}
          error={provato && erroreValore !== null}
          helperText={provato ? erroreValore : undefined}
        />
        <TextField select label="Tipo di codice" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {TIPI_TESSERA.map((t) => (
            <MenuItem key={t} value={t}>
              {etichettaTipoTessera(t)}
            </MenuItem>
          ))}
        </TextField>
        <TextField label="Note (facoltative)" multiline minRows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        <Box sx={{ pt: 1 }}>
          <Button fullWidth variant="contained" disabled={salvando} onClick={() => void salva()}>
            {salvando ? 'Salvataggio…' : 'Salva'}
          </Button>
        </Box>
      </Stack>
      {scansione && (
        <Scansione
          chiudi={(esito) => {
            setScansione(false)
            if (!esito) return
            setValore(esito.valore)
            // Una simbologia che l'app sa disegnare si adotta; le altre lasciano il tipo scelto.
            if (esito.tipo) setTipo(esito.tipo)
          }}
        />
      )}
    </Pagina>
  )
}

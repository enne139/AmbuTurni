import AccessTime from '@mui/icons-material/AccessTime'
import CalculateOutlined from '@mui/icons-material/CalculateOutlined'
import Check from '@mui/icons-material/Check'
import ContentCopy from '@mui/icons-material/ContentCopy'
import Schedule from '@mui/icons-material/Schedule'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { campoRuolo, GrigliaEquipaggio } from '../../componenti/Equipaggio'
import { Caricamento, Errore, Pagina, TitoloSezione, useIndietro } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useCaricamento, useDati } from '../../dati/DatiContext'
import { getAssistenzaById, getTurnoById, nuovoId, saveAssistenza, saveTurno } from '../../dati/helpers'
import { assistenzaVuota, RUOLI, turnoVuoto, type Assistenza, type Turno } from '../../dati/modelli'
import { coloreDaHex, coloreLeggibile, COLORI } from '../../tema'
import { daIso, formatOre, oggiIso, oreDaOrario, parseOre, pulito } from '../../utils/format'

// Modulo di turni e assistenze (turno_form.dart, assistenza_form.dart): le
// assistenze non hanno tipologie. L'associazione è l'unico campo
// obbligatorio: senza, numerazione progressiva e filtro non funzionano.

type Tipo = 'turno' | 'assistenza'

export default function FormAttivita({ tipo }: { tipo: Tipo }) {
  const { id } = useParams()
  const [query] = useSearchParams()
  // Id fisso per tutta la vita del modulo: i dati si ricaricano anche quando
  // si crea una persona al volo, e un id nuovo rimonterebbe il modulo vuoto.
  const [idNuovo] = useState(nuovoId)
  const caricamento = useCaricamento(async () => {
    if (!id) {
      // Dal calendario arriva ?data=: solo una data vera, altrimenti oggi.
      const data = daIso(query.get('data')) ? query.get('data')! : oggiIso()
      return tipo === 'turno' ? turnoVuoto(idNuovo, data) : assistenzaVuota(idNuovo, data)
    }
    return tipo === 'turno' ? getTurnoById(db, id) : getAssistenzaById(db, id)
  })
  const titolo = id
    ? tipo === 'turno'
      ? 'Modifica turno'
      : 'Modifica assistenza'
    : tipo === 'turno'
      ? 'Nuovo turno'
      : 'Nuova assistenza'
  if (caricamento.stato !== 'pronto') {
    return (
      <Pagina titolo={titolo} indietro="/attivita">
        {caricamento.stato === 'caricamento' ? <Caricamento /> : <Errore errore={caricamento.errore} />}
      </Pagina>
    )
  }
  if (!caricamento.dati) {
    return (
      <Pagina titolo={titolo} indietro="/attivita">
        <Errore errore={tipo === 'turno' ? 'Turno non trovato' : 'Assistenza non trovata'} />
      </Pagina>
    )
  }
  // La chiave rimonta il modulo se i dati arrivano di nuovo (altro id).
  return <Modulo key={caricamento.dati.id} tipo={tipo} titolo={titolo} iniziale={caricamento.dati} />
}

function Modulo({ tipo, titolo, iniziale }: { tipo: Tipo; titolo: string; iniziale: Turno | Assistenza }) {
  const anag = useAnagrafiche()
  const { avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const torna = useIndietro('/attivita')
  const [valori, setValori] = useState(iniziale)
  const [ore, setOre] = useState(iniziale.ore !== null ? formatOre(iniziale.ore) : '')
  const [salvando, setSalvando] = useState(false)
  const imposta = (v: Partial<Turno>) => setValori((p) => ({ ...p, ...v }))

  // Senza controllo un testo non valido diventava ore = null in silenzio.
  const oreLette = parseOre(ore)
  const erroreOre =
    ore.trim() === '' ? null : oreLette === null ? 'Formato non valido (es. 8, 8,5 o 8h 30m)' : oreLette < 0 ? 'Le ore non possono essere negative' : null

  /** Le ore dall'orario scritto, solo a richiesta: restano un campo a parte, correggibile a mano. */
  function calcolaOre() {
    const calcolate = oreDaOrario(valori.orario)
    if (calcolate === null) avvisa("Scrivi l'orario come 18:30 - 23:30 per calcolare le ore")
    else setOre(formatOre(calcolate))
  }

  async function salva() {
    if (erroreOre) {
      // Prima il tocco su Salva non faceva niente, senza dire perché.
      avvisa(`Ore: ${erroreOre}`)
      return
    }
    if (!valori.associazione_id) {
      avvisa("Seleziona un'associazione")
      return
    }
    setSalvando(true)
    const dati = { ...valori, ore: oreLette, orario: pulito(valori.orario), note: pulito(valori.note) }
    try {
      if (tipo === 'turno') await saveTurno(db, dati as Turno)
      else await saveAssistenza(db, dati)
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  const turno = tipo === 'turno' ? (valori as Turno) : null

  return (
    <Pagina
      titolo={titolo}
      indietro="/attivita"
      modificato={!salvando && (JSON.stringify(valori) !== JSON.stringify(iniziale) || ore !== (iniziale.ore !== null ? formatOre(iniziale.ore) : ''))}
      azioni={
        salvando ? (
          <CircularProgress size={20} sx={{ m: 1.5 }} />
        ) : (
          <Tooltip title="Salva">
            <IconButton onClick={salva}>
              <Check />
            </IconButton>
          </Tooltip>
        )
      }
    >
      <Stack
        component="form"
        spacing={2.5}
        sx={{ pt: 1 }}
        onSubmit={(e) => {
          e.preventDefault()
          void salva()
        }}
      >
        <Box>
          <TitoloSezione>Associazione *</TitoloSezione>
          <TextField
            select
            value={valori.associazione_id ?? ''}
            onChange={(e) => imposta({ associazione_id: e.target.value || null })}
            slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Associazione' } }}
          >
            <MenuItem value="" disabled>
              <Typography color="text.disabled">Seleziona associazione</Typography>
            </MenuItem>
            {anag.associazioni.map((a) => (
              <MenuItem key={a.id} value={a.id}>
                {a.nome}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        <Box>
          <TitoloSezione>Data, ore e orario</TitoloSezione>
          <Stack direction="row" spacing={1.5}>
            <TextField
              label="Data"
              type="date"
              value={valori.data}
              onChange={(e) => e.target.value && imposta({ data: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              label="Ore (es. 8h 30m)"
              value={ore}
              onChange={(e) => setOre(e.target.value)}
              error={erroreOre !== null}
              helperText={erroreOre}
              slotProps={{
                htmlInput: { inputMode: 'decimal' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Schedule fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Calcola dall'orario">
                        <IconButton size="small" edge="end" onClick={calcolaOre} aria-label="Calcola dall'orario">
                          <CalculateOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Stack>
          {/* Una riga sola: ci va un testo corto tipo "12:00 - 18:00", non una nota. */}
          <TextField
            sx={{ mt: 1.5 }}
            label="Orario"
            placeholder="es. 12:00 - 18:00"
            value={valori.orario ?? ''}
            onChange={(e) => imposta({ orario: e.target.value })}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <AccessTime fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>

        {turno && (
          <Box>
            <TitoloSezione>Tipologia</TitoloSezione>
            {anag.tipologie.length === 0 ? (
              <Typography color="text.disabled" sx={{ fontSize: 13 }}>
                Nessuna tipologia configurata
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {anag.tipologie.map((t) => {
                  const accento = coloreDaHex(t.colore) ?? COLORI.primario
                  const sel = turno.tipologie.includes(t.id)
                  return (
                    <Chip
                      key={t.id}
                      label={t.nome}
                      icon={sel ? <Check sx={{ color: `${accento} !important` }} /> : undefined}
                      variant={sel ? 'filled' : 'outlined'}
                      onClick={() =>
                        imposta({
                          // La prima scelta resta la tipologia primaria.
                          tipologie: sel ? turno.tipologie.filter((x) => x !== t.id) : [...turno.tipologie, t.id],
                        })
                      }
                      aria-pressed={sel}
                      sx={(th) => ({ color: sel ? coloreLeggibile(accento, th) : 'text.secondary', bgcolor: sel ? alpha(accento, 0.25) : undefined })}
                    />
                  )
                })}
              </Box>
            )}
          </Box>
        )}

        <Box>
          <TitoloSezione>Equipaggio — 1ª parte</TitoloSezione>
          <GrigliaEquipaggio parte={1} valori={valori} onChange={(c, v) => imposta({ [c]: v })} />
        </Box>

        <Box>
          <TitoloSezione
            azione={
              turno && (
                <Button
                  size="small"
                  startIcon={<ContentCopy sx={{ fontSize: '14px !important' }} />}
                  sx={{ fontSize: 12, py: 0 }}
                  onClick={() =>
                    imposta(Object.fromEntries(RUOLI.map((r) => [campoRuolo(2, r.chiave), valori[campoRuolo(1, r.chiave)]])))
                  }
                >
                  Copia 1ª parte
                </Button>
              )
            }
          >
            Equipaggio — 2ª parte
          </TitoloSezione>
          <GrigliaEquipaggio parte={2} valori={valori} onChange={(c, v) => imposta({ [c]: v })} />
        </Box>

        <Box>
          <TitoloSezione>Note</TitoloSezione>
          <TextField label="Note" multiline minRows={3} value={valori.note ?? ''} onChange={(e) => imposta({ note: e.target.value })} />
        </Box>
      </Stack>
    </Pagina>
  )
}

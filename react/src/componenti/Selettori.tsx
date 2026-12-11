import Add from '@mui/icons-material/Add'
import Search from '@mui/icons-material/Search'
import { Autocomplete, Box, IconButton, InputAdornment, TextField, Tooltip, Typography } from '@mui/material'
import { db } from '../db/client'
import { useDati } from '../dati/DatiContext'
import { saveMateriale, saveOspedale, savePersona } from '../dati/helpers'
import { etichettaOspedale, nomeCompleto, type Materiale, type Ospedale, type Persona } from '../dati/modelli'
import { useDialoghi } from './Dialoghi'

// Selettori con ricerca per persone, ospedali e materiali, come
// widgets/anag_pickers.dart: si scrive per filtrare, + crea una voce nuova
// (sempre raggiungibile, anche con la lista vuota), la x toglie la scelta.

interface PropsBase<T> {
  voci: T[]
  selezionato: string | null
  onChange: (id: string | null) => void
  etichetta: (v: T) => string
  /** Testo su cui cercare; di solito l'etichetta. */
  testoRicerca?: (v: T) => string
  secondaria?: (v: T) => string | null
  segnaposto: string
  crea: () => Promise<string | null>
  titoloCrea: string
  compatto?: boolean
}

function SelettoreConCrea<T extends { id: string }>(p: PropsBase<T>) {
  const { avvisa } = useDialoghi()
  const valore = p.voci.find((v) => v.id === p.selezionato) ?? null
  const cerca = p.testoRicerca ?? p.etichetta
  return (
    <Autocomplete
      options={p.voci}
      value={valore}
      onChange={(_, v) => p.onChange(v?.id ?? null)}
      getOptionLabel={p.etichetta}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      filterOptions={(opzioni, { inputValue }) => {
        const q = inputValue.trim().toLowerCase()
        return q ? opzioni.filter((o) => cerca(o).toLowerCase().includes(q)) : opzioni
      }}
      noOptionsText="Nessuna voce: tocca + per crearla"
      size={p.compatto ? 'small' : undefined}
      fullWidth
      renderOption={({ key, ...props }, o) => (
        <li key={key} {...props}>
          <Box>
            <Typography sx={{ fontSize: 14 }}>{p.etichetta(o)}</Typography>
            {p.secondaria?.(o) && (
              <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                {p.secondaria(o)}
              </Typography>
            )}
          </Box>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={p.segnaposto}
          // Nella griglia dell'equipaggio il campo è senza bordo, come in Flutter.
          variant={p.compatto ? 'standard' : 'outlined'}
          slotProps={{
            ...params.slotProps,
            // Il titolo sta sopra, in una Typography: questo è il nome per i lettori di schermo.
            htmlInput: { ...params.slotProps.htmlInput, 'aria-label': p.titoloCrea.replace(/^Nuov[oa] /, '') },
            input: {
              ...params.slotProps.input,
              ...(p.compatto ? { disableUnderline: true } : {}),
              startAdornment: p.compatto ? undefined : (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: (
                <>
                  {valore === null && (
                    <Tooltip title={p.titoloCrea}>
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={async () => {
                          // Un errore del database (per esempio un nome già
                          // usato) prima spariva: niente avviso e niente scelta.
                          try {
                            const id = await p.crea()
                            if (id) p.onChange(id)
                          } catch (e) {
                            avvisa(`Non salvato: ${e instanceof Error ? e.message : String(e)}`)
                          }
                        }}
                      >
                        <Add fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  )
}

export function SelettorePersona(p: {
  persone: Persona[]
  selezionato: string | null
  onChange: (id: string | null) => void
}) {
  const { chiediTesto } = useDialoghi()
  const { datiCambiati } = useDati()
  return (
    <SelettoreConCrea
      voci={p.persone}
      selezionato={p.selezionato}
      onChange={p.onChange}
      etichetta={nomeCompleto}
      segnaposto="—"
      compatto
      titoloCrea="Nuova persona"
      crea={async () => {
        const v = await chiediTesto({
          titolo: 'Nuova persona',
          campi: [
            { etichetta: 'Cognome', obbligatorio: true },
            { etichetta: 'Nome', obbligatorio: true },
          ],
        })
        if (!v) return null
        // L'id restituito seleziona la voce nuova anche con degli omonimi.
        const id = await savePersona(db, v[0], v[1])
        datiCambiati()
        return id
      }}
    />
  )
}

export function SelettoreOspedale(p: {
  ospedali: Ospedale[]
  selezionato: string | null
  onChange: (id: string | null) => void
}) {
  const { chiediTesto, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  return (
    <SelettoreConCrea
      voci={p.ospedali}
      selezionato={p.selezionato}
      onChange={p.onChange}
      etichetta={etichettaOspedale}
      testoRicerca={(o) => `${o.nome} ${o.citta ?? ''}`}
      secondaria={(o) => o.citta}
      segnaposto="Cerca ospedale..."
      titoloCrea="Nuovo ospedale"
      crea={async () => {
        const v = await chiediTesto({
          titolo: 'Nuovo ospedale',
          campi: [{ etichetta: 'Nome', obbligatorio: true }, { etichetta: 'Città (opzionale)' }],
        })
        if (!v) return null
        // Il nome è UNIQUE nel database: se c'è già si sceglie quello.
        const esistente = p.ospedali.find((o) => o.nome === v[0])
        if (esistente) {
          avvisa(`"${v[0]}" c'è già: l'ho selezionato.`)
          return esistente.id
        }
        const id = await saveOspedale(db, { nome: v[0], citta: v[1] || null, via: null })
        datiCambiati()
        return id
      }}
    />
  )
}

export function SelettoreMateriale(p: {
  materiali: Materiale[]
  selezionato: string | null
  onChange: (id: string | null) => void
}) {
  const { chiediTesto, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  return (
    <SelettoreConCrea
      voci={p.materiali}
      selezionato={p.selezionato}
      onChange={p.onChange}
      etichetta={(m) => m.nome}
      segnaposto="Cerca materiale..."
      titoloCrea="Nuovo materiale"
      crea={async () => {
        const v = await chiediTesto({ titolo: 'Nuovo materiale', campi: [{ etichetta: 'Nome', obbligatorio: true }] })
        if (!v) return null
        const esistente = p.materiali.find((m) => m.nome === v[0])
        if (esistente) {
          avvisa(`"${v[0]}" c'è già: l'ho selezionato.`)
          return esistente.id
        }
        const id = await saveMateriale(db, v[0])
        datiCambiati()
        return id
      }}
    />
  )
}

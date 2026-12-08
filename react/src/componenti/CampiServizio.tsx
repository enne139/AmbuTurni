import { Autocomplete, Box, Chip, Stack, TextField, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { campoSpeciale, etaDi, etichetta, formatNumeroCampo, opzione, pulisci, sessoDi, TIPO, type CampoServizio, type OpzioneCampo } from '../dati/campi'
import { coloreDaHex } from '../tema'

// Campi personalizzati dei servizi (widgets/campi_servizio.dart): pallino
// colorato, valori nella card del servizio e combo con ricerca del modulo.

/** Pallino del colore di un'opzione; grigio se non ne ha. */
export function PallinoColore({ colore, dimensione = 12 }: { colore: string | null | undefined; dimensione?: number }) {
  return (
    <Box
      component="span"
      sx={(t) => ({
        display: 'inline-block',
        flexShrink: 0,
        width: dimensione,
        height: dimensione,
        borderRadius: '50%',
        bgcolor: coloreDaHex(colore) ?? alpha(t.palette.text.primary, 0.24),
      })}
    />
  )
}

function Voce({ nome, valore, colore }: { nome: string; valore: string; colore?: string | null }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 12 }}>
      <Typography component="span" color="text.secondary" sx={{ fontSize: 12, opacity: 0.8 }}>
        {nome}
      </Typography>
      {colore !== undefined && <PallinoColore colore={colore} dimensione={10} />}
      <Typography component="span" sx={{ fontSize: 12, fontWeight: 600, opacity: 0.85 }}>
        {valore}
      </Typography>
    </Box>
  )
}

/**
 * Valori dei campi visibili di un servizio: "Sesso F  Età 45  Colore ● Giallo".
 * Solo quelli con un valore valido; le tabelle orari sotto, come tabelline.
 */
export function ValoriCampiServizio({ campi, valori }: { campi: CampoServizio[]; valori: Record<string, unknown> }) {
  const voci: React.ReactNode[] = []
  const tabelle: React.ReactNode[] = []
  for (const campo of campi) {
    const valore = pulisci(campo, valori[campo.id])
    if (campoSpeciale(campo)) {
      const sesso = sessoDi(campo, valore)
      const eta = etaDi(campo, valore)
      if (sesso) voci.push(<Voce key={`${campo.id}.s`} nome="Sesso" valore={sesso.nome} />)
      if (eta !== null) voci.push(<Voce key={`${campo.id}.e`} nome="Età" valore={formatNumeroCampo(eta)} />)
      continue
    }
    if (campo.tipo === TIPO.tabellaOrari) {
      if (valore && typeof valore === 'object') {
        const orari = valore as Record<string, string>
        tabelle.push(
          <Box key={campo.id} sx={{ mt: 0.5, fontSize: 12 }}>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              {campo.nome}
            </Typography>
            <Box component="table" sx={{ borderSpacing: 0 }}>
              <tbody>
                {campo.opzioni
                  .filter((o) => o.id in orari)
                  .map((o) => (
                    <tr key={o.id}>
                      <Box component="td" sx={{ pr: 1.5, color: 'text.secondary' }}>
                        {o.nome}
                      </Box>
                      <Box component="td" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {orari[o.id]}
                      </Box>
                    </tr>
                  ))}
              </tbody>
            </Box>
          </Box>,
        )
      }
      continue
    }
    const testo = etichetta(campo, valore)
    if (testo === null) continue
    voci.push(
      <Voce
        key={campo.id}
        nome={campo.nome}
        valore={testo}
        colore={campo.tipo === TIPO.colori ? (opzione(campo, valore)?.colore ?? null) : undefined}
      />,
    )
  }
  if (voci.length === 0 && tabelle.length === 0) return null
  return (
    <Box sx={{ mt: 0.5 }}>
      {voci.length > 0 && <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.25 }}>{voci}</Box>}
      {tabelle}
    </Box>
  )
}

/**
 * Combo con ricerca: valori scelti come chip con la x, sotto un campo che
 * filtra l'elenco. Gli id si salvano nell'ordine dell'elenco, come la combo
 * box, così i due tipi salvano lo stesso valore.
 */
export function SceltaConRicerca({
  campo,
  scelti,
  onChange,
}: {
  campo: CampoServizio
  scelti: string[]
  onChange: (ids: string[]) => void
}) {
  const con = (id: string, scelto: boolean) =>
    campo.opzioni.filter((o) => (o.id === id ? scelto : scelti.includes(o.id))).map((o) => o.id)
  const opzioniScelte = campo.opzioni.filter((o) => scelti.includes(o.id))
  return (
    <Stack spacing={1}>
      {opzioniScelte.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {opzioniScelte.map((o) => (
            <Chip key={o.id} label={o.nome} onDelete={() => onChange(con(o.id, false))} />
          ))}
        </Box>
      )}
      <Autocomplete<OpzioneCampo>
        options={campo.opzioni.filter((o) => !scelti.includes(o.id))}
        value={null}
        // Dopo la scelta il campo si svuota, pronto per il valore successivo.
        blurOnSelect={false}
        clearOnBlur
        onChange={(_, o) => o && onChange(con(o.id, true))}
        getOptionLabel={(o) => o.nome}
        noOptionsText="Nessun valore"
        renderInput={(params) => <TextField {...params} placeholder="Cerca e aggiungi" />}
      />
    </Stack>
  )
}

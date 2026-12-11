import { Box, Card, CardActionArea, CardContent, Divider, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import type { ReactNode } from 'react'
import type { Assistenza, Turno } from '../dati/modelli'
import { coloreCodice, coloreDaHex, coloreLeggibile, COLORI } from '../tema'
import { formatData, formatOre } from '../utils/format'

// Pezzi piccoli condivisi da più schermate: chip dei codici, card di turni
// e assistenze, righe etichetta/valore. Le note in markdown stanno in
// Note.tsx: react-markdown pesa, e così resta fuori dalla lista attività.

/** Chip colorato di un codice chiamata o uscita (widgets/codice_chip.dart). */
export function CodiceChip({ codice, prefisso = '' }: { codice: string | null; prefisso?: string }) {
  if (!codice) return null
  const colore = coloreCodice(codice)
  return (
    <Box
      component="span"
      sx={(t) => ({
        px: 1,
        py: 0.375,
        borderRadius: '6px',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.5,
        color: coloreLeggibile(colore, t),
        bgcolor: alpha(colore, 0.2),
        border: `1px solid ${alpha(colore, 0.6)}`,
      })}
    >
      {prefisso ? `${prefisso}: ${codice}` : codice}
    </Box>
  )
}

/** Riquadro col numero progressivo nel colore dell'associazione. */
function Numero({ numero, colore }: { numero: number | null; colore: string | null | undefined }) {
  const accento = coloreDaHex(colore) ?? COLORI.primario
  return (
    <Box
      sx={(t) => ({
        width: 44,
        height: 44,
        flexShrink: 0,
        borderRadius: '8px',
        display: 'grid',
        placeItems: 'center',
        bgcolor: alpha(accento, 0.15),
        border: `1px solid ${alpha(accento, 0.4)}`,
        color: coloreLeggibile(accento, t),
        fontWeight: 700,
        fontSize: 13,
      })}
    >
      #{numero ?? '—'}
    </Box>
  )
}

/** Card di un turno (widgets/turno_card.dart). */
export function CardTurno({
  turno,
  nomeTipologia,
  onClick,
}: {
  turno: Turno
  nomeTipologia: (id: string) => string
  onClick: () => void
}) {
  const sottotitolo = [turno.associazione_nome, turno.tipologie.map(nomeTipologia).join(' · ')].filter(Boolean).join(' · ')
  return (
    <Card sx={{ mb: 1.25 }}>
      <CardActionArea onClick={onClick} sx={{ p: 1.75, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Numero numero={turno.numero_progressivo} colore={turno.associazione_colore} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{formatData(turno.data)}</Typography>
          {sottotitolo && (
            <Typography noWrap color="text.secondary" sx={{ fontSize: 12, mt: 0.25 }}>
              {sottotitolo}
            </Typography>
          )}
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography color="primary" sx={{ fontWeight: 600 }}>
            {formatOre(turno.ore)}
          </Typography>
          {turno.num_servizi > 0 && (
            <Typography
              component="span"
              sx={(t) => ({
                display: 'inline-block',
                mt: 0.5,
                px: 0.75,
                py: 0.25,
                borderRadius: '6px',
                fontSize: 11,
                bgcolor: alpha(t.palette.text.primary, 0.12),
                color: 'text.secondary',
              })}
            >
              {turno.num_servizi} serv.
            </Typography>
          )}
        </Box>
      </CardActionArea>
    </Card>
  )
}

/** Card di un'assistenza (widgets/assistenza_card.dart). */
export function CardAssistenza({ assistenza, onClick }: { assistenza: Assistenza; onClick: () => void }) {
  return (
    <Card sx={{ mb: 1.25 }}>
      <CardActionArea onClick={onClick} sx={{ p: 1.75, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Numero numero={assistenza.numero_progressivo} colore={assistenza.associazione_colore} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{formatData(assistenza.data)}</Typography>
          {assistenza.associazione_nome && (
            <Typography noWrap color="text.secondary" sx={{ fontSize: 12 }}>
              {assistenza.associazione_nome}
            </Typography>
          )}
        </Box>
        <Typography color="primary" sx={{ fontWeight: 600 }}>
          {formatOre(assistenza.ore)}
        </Typography>
      </CardActionArea>
    </Card>
  )
}

/** Riga etichetta | valore delle card di dettaglio. */
export function RigaInfo({ etichetta, valore }: { etichetta: string; valore: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', py: 0.5, fontSize: 13 }}>
      <Typography color="text.secondary" sx={{ width: 110, flexShrink: 0, fontSize: 13 }}>
        {etichetta}
      </Typography>
      <Typography component="div" sx={{ fontSize: 13, minWidth: 0, wordBreak: 'break-word' }}>
        {valore}
      </Typography>
    </Box>
  )
}

/** Card con titolo rosso e riga divisoria, come le card del dettaglio Flutter. */
export function CardSezione({ titolo, azione, children }: { titolo: string; azione?: ReactNode; children: ReactNode }) {
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
          <Typography color="primary" sx={{ fontWeight: 600 }}>
            {titolo}
          </Typography>
          {azione}
        </Box>
        <Divider sx={{ my: 1 }} />
        {children}
      </CardContent>
    </Card>
  )
}

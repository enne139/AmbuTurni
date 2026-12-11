import ChevronLeft from '@mui/icons-material/ChevronLeft'
import ChevronRight from '@mui/icons-material/ChevronRight'
import { Box, Button, ButtonBase, Divider, IconButton, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useMemo, useState, type ReactNode } from 'react'
import { COLORI } from '../tema'
import { dataIso, formatData, GIORNI_SETTIMANA, MESI, oggiIso } from '../utils/format'

// Vista calendario mensile, alternativa alla lista (widgets/calendario_mensile.dart):
// griglia del mese con un pallino per elemento e, sotto, gli elementi del
// giorno scelto. Il giorno scelto è del chiamante (serve anche al pulsante +
// per precompilare la data); il mese mostrato è solo di questa vista.

interface Props<T> {
  elementi: T[]
  dataDi: (e: T) => string
  coloreDi: (e: T) => string | null
  chiave: (e: T) => string
  renderElemento: (e: T) => ReactNode
  etichettaConteggio: (n: number) => string
  testoVuoto: string
  giorno: Date
  onGiorno: (d: Date) => void
}

export function CalendarioMensile<T>(p: Props<T>) {
  const [mese, setMese] = useState(() => new Date(p.giorno.getFullYear(), p.giorno.getMonth(), 1))
  // Se il giorno scelto cambia mese da fuori, la griglia lo segue
  // (aggiustamento durante il render, senza effetto).
  const [giornoVisto, setGiornoVisto] = useState(p.giorno)
  if (giornoVisto !== p.giorno) {
    setGiornoVisto(p.giorno)
    if (p.giorno.getFullYear() !== mese.getFullYear() || p.giorno.getMonth() !== mese.getMonth()) {
      setMese(new Date(p.giorno.getFullYear(), p.giorno.getMonth(), 1))
    }
  }

  // Raggruppati per giorno solo quando cambia la lista, non a ogni tocco.
  const perGiorno = useMemo(() => {
    const m = new Map<string, T[]>()
    for (const e of p.elementi) {
      const k = p.dataDi(e).slice(0, 10)
      const lista = m.get(k)
      if (lista) lista.push(e)
      else m.set(k, [e])
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.elementi])

  const selIso = dataIso(p.giorno)
  const oggi = oggiIso()
  const delGiorno = perGiorno.get(selIso) ?? []
  // La griglia parte dal lunedì.
  const offset = (mese.getDay() + 6) % 7
  const giorniNelMese = new Date(mese.getFullYear(), mese.getMonth() + 1, 0).getDate()
  const celle = Math.ceil((offset + giorniNelMese) / 7) * 7

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', pl: 2, pr: 0.5, pt: 1 }}>
        <Typography sx={{ flexGrow: 1, fontWeight: 600 }}>
          {MESI[mese.getMonth()]} {mese.getFullYear()}
        </Typography>
        <Button
          onClick={() => {
            const d = new Date()
            p.onGiorno(new Date(d.getFullYear(), d.getMonth(), d.getDate()))
            setMese(new Date(d.getFullYear(), d.getMonth(), 1))
          }}
        >
          Oggi
        </Button>
        <IconButton aria-label="Mese precedente" onClick={() => setMese(new Date(mese.getFullYear(), mese.getMonth() - 1, 1))}>
          <ChevronLeft />
        </IconButton>
        <IconButton aria-label="Mese successivo" onClick={() => setMese(new Date(mese.getFullYear(), mese.getMonth() + 1, 1))}>
          <ChevronRight />
        </IconButton>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', px: 1, py: 0.5 }}>
        {GIORNI_SETTIMANA.map((g) => (
          <Typography key={g} color="text.disabled" sx={{ textAlign: 'center', fontSize: 11, fontWeight: 600 }}>
            {g}
          </Typography>
        ))}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', px: 1 }}>
        {Array.from({ length: celle }, (_, i) => {
          const numero = i - offset + 1
          const d = new Date(mese.getFullYear(), mese.getMonth(), numero)
          const nelMese = numero >= 1 && numero <= giorniNelMese
          const iso = dataIso(d)
          const elementi = nelMese ? (perGiorno.get(iso) ?? []) : []
          const selezionato = nelMese && iso === selIso
          const eOggi = iso === oggi
          return (
            <ButtonBase
              key={i}
              disabled={!nelMese}
              onClick={() => p.onGiorno(d)}
              // Per i lettori di schermo: la data intera e quanti elementi ha,
              // non solo il numero (i pallini non hanno testo).
              aria-label={`${formatData(iso)}${elementi.length ? `, ${elementi.length} ${elementi.length === 1 ? 'elemento' : 'elementi'}` : ''}`}
              aria-pressed={selezionato}
              aria-current={eOggi ? 'date' : undefined}
              sx={(t) => ({
                height: 48,
                m: '1px',
                borderRadius: '8px',
                flexDirection: 'column',
                bgcolor: selezionato ? alpha(COLORI.primario, 0.18) : undefined,
                border: selezionato
                  ? `1px solid ${COLORI.primario}`
                  : eOggi
                    ? `1px solid ${alpha(t.palette.text.primary, 0.24)}`
                    : '1px solid transparent',
              })}
            >
              <Typography
                component="span"
                sx={(t) => ({
                  fontSize: 13,
                  fontWeight: selezionato || eOggi ? 700 : 400,
                  color: !nelMese ? alpha(t.palette.text.primary, 0.24) : eOggi ? 'primary.main' : 'text.primary',
                })}
              >
                {d.getDate()}
              </Typography>
              {/* Altezza fissa anche senza pallini: i numeri non ballano. */}
              <Box sx={{ height: 8, display: 'flex', gap: '2px', alignItems: 'center' }}>
                {elementi.slice(0, 4).map((e) => (
                  <Box
                    key={p.chiave(e)}
                    sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: p.coloreDi(e) ?? COLORI.primario }}
                  />
                ))}
              </Box>
            </ButtonBase>
          )
        })}
      </Box>
      <Divider sx={{ mt: 1 }} />
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', px: 2, pt: 1.5, pb: 0.5 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{formatData(selIso)}</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 13 }}>
          {p.etichettaConteggio(delGiorno.length)}
        </Typography>
      </Box>
      <Box sx={{ px: 2, pt: 1 }}>
        {delGiorno.length === 0 ? (
          <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 13, py: 4 }}>
            {p.testoVuoto}
          </Typography>
        ) : (
          delGiorno.map((e) => <Box key={p.chiave(e)}>{p.renderElemento(e)}</Box>)
        )}
      </Box>
    </Box>
  )
}

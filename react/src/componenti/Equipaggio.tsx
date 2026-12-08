import DirectionsCar from '@mui/icons-material/DirectionsCar'
import HeadsetMic from '@mui/icons-material/HeadsetMic'
import MedicalServices from '@mui/icons-material/MedicalServices'
import Person from '@mui/icons-material/Person'
import PersonOutline from '@mui/icons-material/PersonOutlineOutlined'
import { Box, Divider, Typography } from '@mui/material'
import { Fragment, type ReactNode } from 'react'
import { useAnagrafiche } from '../dati/Anagrafiche'
import { nomeCompleto, RUOLI, type CampoEquipaggio, type ChiaveRuolo, type Equipaggio } from '../dati/modelli'
import { CardSezione } from './Elementi'
import { SelettorePersona } from './Selettori'

// Equipaggio di turni e assistenze: la griglia del modulo (un selettore per
// ruolo, con l'etichetta sempre visibile) e la card del dettaglio.

const ICONE: Record<ChiaveRuolo, ReactNode> = {
  autista: <DirectionsCar sx={{ fontSize: 16 }} />,
  cs: <MedicalServices sx={{ fontSize: 16 }} />,
  terzo: <Person sx={{ fontSize: 16 }} />,
  quarto: <PersonOutline sx={{ fontSize: 16 }} />,
  centralinista: <HeadsetMic sx={{ fontSize: 16 }} />,
}

// Etichette corte del dettaglio, dove lo spazio è poco.
const BREVI: Record<ChiaveRuolo, string> = {
  autista: 'Autista',
  cs: 'CS',
  terzo: 'Terzo',
  quarto: 'Quarto',
  centralinista: 'Centralino',
}

export const campoRuolo = (parte: 1 | 2, ruolo: ChiaveRuolo) => `eq${parte}_${ruolo}_id` as CampoEquipaggio

/** Griglia di una parte dell'equipaggio nel modulo. */
export function GrigliaEquipaggio({
  parte,
  valori,
  onChange,
}: {
  parte: 1 | 2
  valori: Equipaggio
  onChange: (campo: CampoEquipaggio, id: string | null) => void
}) {
  const { persone } = useAnagrafiche()
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
      {RUOLI.map((r, i) => {
        const campo = campoRuolo(parte, r.chiave)
        return (
          <Fragment key={r.chiave}>
            {i > 0 && <Divider sx={{ mx: 1.5 }} />}
            <Box sx={{ display: 'flex', alignItems: 'center', px: 1.5, py: 0.5, gap: 1 }}>
              <Box sx={{ color: 'text.disabled', display: 'flex' }}>{ICONE[r.chiave]}</Box>
              <Typography color="text.secondary" sx={{ width: 110, flexShrink: 0, fontSize: 13 }}>
                {r.chiave === 'cs' ? 'Capo Servizio' : r.nome}
              </Typography>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <SelettorePersona persone={persone} selezionato={valori[campo]} onChange={(id) => onChange(campo, id)} />
              </Box>
            </Box>
          </Fragment>
        )
      })}
    </Box>
  )
}

export const haEquipaggio = (e: Equipaggio, parte?: 1 | 2) =>
  RUOLI.some((r) => (parte !== 2 && e[campoRuolo(1, r.chiave)]) || (parte !== 1 && e[campoRuolo(2, r.chiave)]))

/**
 * Card dell'equipaggio nel dettaglio. Con un cambio a metà turno le due
 * parti stanno affiancate riga per ruolo, per confrontarle senza scorrere.
 */
export function CardEquipaggio({ equipaggio }: { equipaggio: Equipaggio }) {
  const anag = useAnagrafiche()
  if (!haEquipaggio(equipaggio)) return null
  const due = haEquipaggio(equipaggio, 2)
  const nome = (id: string | null) => {
    if (!id) return <Typography sx={{ fontSize: 13, color: 'text.disabled' }}>—</Typography>
    const p = anag.persona(id)
    return <Typography sx={{ fontSize: 13 }}>{p ? nomeCompleto(p) : ''}</Typography>
  }
  const ruoli = RUOLI.filter((r) => equipaggio[campoRuolo(1, r.chiave)] || equipaggio[campoRuolo(2, r.chiave)])
  const colonne = due ? '72px 1fr 1fr' : '72px 1fr'
  return (
    <CardSezione titolo="Equipaggio">
      <Box sx={{ display: 'grid', gridTemplateColumns: colonne, columnGap: 1.5, rowGap: 0.75 }}>
        {due && (
          <>
            <span />
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              1ª parte
            </Typography>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              2ª parte
            </Typography>
          </>
        )}
        {ruoli.map((r) => (
          <Fragment key={r.chiave}>
            <Typography color="text.disabled" sx={{ fontSize: 12, pt: '1px' }}>
              {BREVI[r.chiave]}
            </Typography>
            {nome(equipaggio[campoRuolo(1, r.chiave)])}
            {due && nome(equipaggio[campoRuolo(2, r.chiave)])}
          </Fragment>
        ))}
      </Box>
    </CardSezione>
  )
}

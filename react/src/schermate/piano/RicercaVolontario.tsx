import { alpha, Box, Card, CardActionArea, InputBase, Typography } from '@mui/material'
import { useEffect, useRef } from 'react'
import { Navigate } from 'react-router'
import { Pagina, useIndietro } from '../../componenti/Pagina'
import { ETICHETTA_RUOLO, type SlotPiano } from '../../piano/pianoMensile'
import { setGiorno, setNomeCercato, usePiano } from '../../piano/statoPiano'
import { coloreLeggibile } from '../../tema'
import { GIORNI_SETTIMANA } from '../../utils/format'
import { colorePerSlot, titoloSlot } from './aspetto'

// Ricerca di un volontario nei turni del mese, in titolari e sostituti, in
// ordine di data. Un tocco su un risultato torna al calendario su quel
// giorno. Il testo è anche il "nome cercato" dei segnalini: si salva a ogni
// modifica, e svuotare il campo lo dimentica.

export default function RicercaVolontario() {
  const p = usePiano()
  const indietro = useIndietro('/piano-turni')
  const campo = useRef<HTMLInputElement>(null)

  // Ripropone l'ultima ricerca già selezionata: scrivere un nome nuovo la sostituisce.
  useEffect(() => campo.current?.select(), [])

  // Pagina riaperta da un link o da una ricarica: il piano non è in memoria.
  if (!p.piano) return <Navigate to="/piano-turni" replace />
  const piano = p.piano
  const q = p.nomeCercato.trim()
  const risultati = piano.cercaNome(q)

  return (
    <Pagina
      indietro="/piano-turni"
      titolo={
        <InputBase
          inputRef={campo}
          autoFocus
          fullWidth
          placeholder="Cerca nome o cognome..."
          value={p.nomeCercato}
          // Niente attesa fra un tasto e l'altro: la lista è già in memoria.
          onChange={(e) => setNomeCercato(e.target.value)}
          sx={{ color: 'inherit', fontSize: 18 }}
        />
      }
    >
      {!q ? (
        <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 13, py: 6 }}>
          Scrivi parte del nome per cercarlo nei turni del mese
        </Typography>
      ) : risultati.length === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center', fontSize: 13, py: 6 }}>
          Nessun turno trovato per "{q}"
        </Typography>
      ) : (
        <Box sx={{ py: 1 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>
            {risultati.length === 1 ? '1 turno trovato' : `${risultati.length} turni trovati`}
          </Typography>
          {risultati.map((s, i) => (
            <Risultato
              key={i}
              slot={s}
              settimana={GIORNI_SETTIMANA[(new Date(piano.anno, piano.mese - 1, s.giorno).getDay() + 6) % 7]}
              onClick={() => {
                setGiorno(s.giorno)
                indietro()
              }}
            />
          ))}
        </Box>
      )}
    </Pagina>
  )
}

function Risultato({ slot, settimana, onClick }: { slot: SlotPiano; settimana: string; onClick: () => void }) {
  const colore = colorePerSlot(slot)
  // Nel titolo del centralino la fascia c'è già; per gli altri si aggiunge il ruolo.
  const ruolo = slot.ruolo === 'centralino' ? '' : ` · ${ETICHETTA_RUOLO[slot.ruolo]}`
  const dettagli = [slot.titolare && `Di turno: ${slot.titolare}`, slot.sostituti && `Sost.: ${slot.sostituti}`, slot.note && `Nota: ${slot.note}`].filter(Boolean).join(' · ')
  return (
    <Card sx={{ mb: 1 }}>
      <CardActionArea onClick={onClick} sx={{ display: 'flex', justifyContent: 'flex-start', gap: 2, px: 2, py: 1 }}>
        <Box
          sx={(t) => ({
            width: 40,
            height: 40,
            flexShrink: 0,
            borderRadius: '8px',
            display: 'grid',
            placeItems: 'center',
            alignContent: 'center',
            bgcolor: alpha(colore, 0.15),
            border: 1,
            borderColor: alpha(colore, 0.4),
            color: coloreLeggibile(colore, t),
          })}
        >
          <Typography sx={{ fontSize: 9, fontWeight: 600, lineHeight: 1.2 }}>{settimana}</Typography>
          <Typography sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>{slot.giorno}</Typography>
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
            {titoloSlot(slot)}
            {ruolo}
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            {dettagli}
          </Typography>
        </Box>
      </CardActionArea>
    </Card>
  )
}

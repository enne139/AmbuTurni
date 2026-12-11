import { Box, Typography } from '@mui/material'
import { useNavigate, useParams } from 'react-router'
import { CardAssistenza, CardTurno } from '../../componenti/Elementi'
import { Caricamento, Errore, Pagina, Vuoto } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useCaricamento } from '../../dati/DatiContext'
import { getAssistenzePerPersona, getTurniPerOspedale, getTurniPerPersona } from '../../dati/helpers'
import { etichettaOspedale, nomeCompleto } from '../../dati/modelli'
import EventNote from '@mui/icons-material/EventNote'

// Turni e assistenze di una persona, turni con un ospedale
// (turni_filtrati_screen.dart), aperti dalle Anagrafiche.

function Titolo({ children }: { children: string }) {
  return (
    <Typography color="primary" sx={{ fontWeight: 600, fontSize: 14, px: 0.5, pb: 1, pt: 1 }}>
      {children}
    </Typography>
  )
}

export function TurniPersona() {
  const { id = '' } = useParams()
  const anag = useAnagrafiche()
  const navigate = useNavigate()
  const persona = anag.persona(id)
  const caricamento = useCaricamento(
    // Le due letture insieme, non una dopo l'altra.
    async () => {
      const [turni, assistenze] = await Promise.all([getTurniPerPersona(db, id), getAssistenzePerPersona(db, id)])
      return { turni, assistenze }
    },
    [id],
  )
  const { nomeTipologia } = anag
  return (
    // Titolo vuoto finché le anagrafiche non arrivano: prima lampeggiava "Persona".
    <Pagina titolo={persona ? nomeCompleto(persona) : anag.caricato ? 'Persona' : ''} indietro="/anagrafiche">
      {caricamento.stato === 'caricamento' && <Caricamento />}
      {caricamento.stato === 'errore' && <Errore errore={caricamento.errore} />}
      {caricamento.stato === 'pronto' &&
        (caricamento.dati.turni.length === 0 && caricamento.dati.assistenze.length === 0 ? (
          <Vuoto icona={<EventNote />} titolo="Nessun turno o assistenza trovati" />
        ) : (
          <Box>
            {caricamento.dati.turni.length > 0 && (
              <>
                <Titolo>{`Turni (${caricamento.dati.turni.length})`}</Titolo>
                {caricamento.dati.turni.map((t) => (
                  <CardTurno key={t.id} turno={t} nomeTipologia={nomeTipologia} onClick={() => void navigate(`/turni/${t.id}`)} />
                ))}
              </>
            )}
            {caricamento.dati.assistenze.length > 0 && (
              <>
                <Titolo>{`Assistenze (${caricamento.dati.assistenze.length})`}</Titolo>
                {caricamento.dati.assistenze.map((a) => (
                  <CardAssistenza key={a.id} assistenza={a} onClick={() => void navigate(`/assistenze/${a.id}`)} />
                ))}
              </>
            )}
          </Box>
        ))}
    </Pagina>
  )
}

export function TurniOspedale() {
  const { id = '' } = useParams()
  const anag = useAnagrafiche()
  const navigate = useNavigate()
  const ospedale = anag.ospedale(id)
  const caricamento = useCaricamento(() => getTurniPerOspedale(db, id), [id])
  const { nomeTipologia } = anag
  return (
    <Pagina titolo={ospedale ? etichettaOspedale(ospedale) : anag.caricato ? 'Ospedale' : ''} indietro="/anagrafiche">
      {caricamento.stato === 'caricamento' && <Caricamento />}
      {caricamento.stato === 'errore' && <Errore errore={caricamento.errore} />}
      {caricamento.stato === 'pronto' &&
        (caricamento.dati.length === 0 ? (
          <Vuoto icona={<EventNote />} titolo="Nessun turno trovato" />
        ) : (
          <Box sx={{ pt: 1 }}>
            {caricamento.dati.map((t) => (
              <CardTurno key={t.id} turno={t} nomeTipologia={nomeTipologia} onClick={() => void navigate(`/turni/${t.id}`)} />
            ))}
          </Box>
        ))}
    </Pagina>
  )
}

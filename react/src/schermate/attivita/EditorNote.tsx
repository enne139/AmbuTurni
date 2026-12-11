import Check from '@mui/icons-material/Check'
import { IconButton, InputBase, Tooltip } from '@mui/material'
import { useState } from 'react'
import { useParams } from 'react-router'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Errore, Pagina, useIndietro } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useCaricamento, useDati } from '../../dati/DatiContext'
import { getAssistenzaById, getTurnoById, saveAssistenza, saveTurno } from '../../dati/helpers'
import type { Assistenza, Turno } from '../../dati/modelli'

// Note a schermo intero (screens/shared/note_editor_screen.dart): il campo
// piccolo del modulo è stretto per note lunghe in markdown. Salva solo le
// note, senza passare dal modulo completo.

type Tipo = 'turno' | 'assistenza'

export default function EditorNote({ tipo }: { tipo: Tipo }) {
  const { id = '' } = useParams()
  // Una ricarica dei dati non rimonta l'editor: il testo che si sta scrivendo resta.
  const caricamento = useCaricamento(() => (tipo === 'turno' ? getTurnoById(db, id) : getAssistenzaById(db, id)), [id])
  if (caricamento.stato === 'pronto' && caricamento.dati) return <Editor tipo={tipo} attivita={caricamento.dati} />
  return (
    <Pagina titolo="Note" indietro="/attivita">
      {caricamento.stato === 'caricamento' ? (
        <Caricamento />
      ) : (
        <Errore errore={caricamento.stato === 'errore' ? caricamento.errore : 'Non trovato'} />
      )}
    </Pagina>
  )
}

function Editor({ tipo, attivita }: { tipo: Tipo; attivita: Turno | Assistenza }) {
  const [testo, setTesto] = useState(attivita.note ?? '')
  const { avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const torna = useIndietro(`/${tipo === 'turno' ? 'turni' : 'assistenze'}/${attivita.id}`)
  // Un secondo tocco su Salva mentre si salva tornava indietro due volte,
  // uscendo anche dal dettaglio.
  const [salvando, setSalvando] = useState(false)

  async function salva() {
    if (salvando) return
    setSalvando(true)
    const note = testo.trim() || null
    try {
      // Si rilegge la riga: nel frattempo può essere cambiato altro (servizi, numerazione).
      const attuale = tipo === 'turno' ? await getTurnoById(db, attivita.id) : await getAssistenzaById(db, attivita.id)
      if (!attuale) throw new Error('non trovato')
      if (tipo === 'turno') await saveTurno(db, { ...(attuale as Turno), note })
      else await saveAssistenza(db, { ...attuale, note })
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  return (
    <Pagina
      titolo="Note"
      indietro="/attivita"
      modificato={!salvando && (testo.trim() || null) !== (attivita.note?.trim() || null)}
      azioni={
        <Tooltip title="Salva">
          <IconButton onClick={() => void salva()} disabled={salvando}>
            <Check />
          </IconButton>
        </Tooltip>
      }
    >
      <InputBase
        autoFocus
        multiline
        fullWidth
        minRows={12}
        value={testo}
        onChange={(e) => setTesto(e.target.value)}
        placeholder="Note in markdown (es. **grassetto**, *corsivo*, - lista, # titolo)"
        sx={{ fontSize: 14, alignItems: 'flex-start', flexGrow: 1, py: 1 }}
      />
    </Pagina>
  )
}

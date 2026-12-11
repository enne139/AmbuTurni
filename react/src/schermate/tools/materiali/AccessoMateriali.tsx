import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { AccessoRichiesto } from '../../../componenti/Accesso'
import { Pagina, useIndietro } from '../../../componenti/Pagina'
import { PREF, scriviPref } from '../../../utils/prefs'

// Accesso aperto da "Condividi" o dall'avviso della lista: si chiude da
// sola appena l'accesso è completo (anche il cambio password obbligatorio).
export default function AccessoMateriali() {
  const location = useLocation()
  const attiva = (location.state as { attivaCondividi?: boolean } | null)?.attivaCondividi === true
  return (
    <Pagina titolo="Accedi per condividere" indietro="/tools/materiali-usati" piena>
      <AccessoRichiesto>{() => <Chiudi attivaCondividi={attiva} />}</AccessoRichiesto>
    </Pagina>
  )
}

function Chiudi({ attivaCondividi }: { attivaCondividi: boolean }) {
  const torna = useIndietro('/tools/materiali-usati')
  // In sviluppo (StrictMode) l'effetto gira due volte: due navigate(-1)
  // saltavano anche la lista.
  const fatto = useRef(false)
  useEffect(() => {
    if (fatto.current) return
    fatto.current = true
    // Dall'interruttore: l'accesso serviva proprio per accenderlo.
    if (attivaCondividi) scriviPref(PREF.materialiCondivisi, true)
    torna()
    // Una volta sola, appena l'accesso è fatto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

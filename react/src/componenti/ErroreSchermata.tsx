import { Alert, Box, Button } from '@mui/material'
import { Component, type ErrorInfo, type ReactNode } from 'react'

// Rete di sicurezza per gli errori durante il disegno. Senza, un dato
// strano (per esempio da un backup) lasciava la pagina bianca, senza nessun
// pulsante per uscirne. Attorno alle schermate tiene la barra delle schede,
// così si può andare altrove; attorno a tutta l'app evita la pagina bianca.

/** Un pezzo dell'app non scaricato: dopo un aggiornamento i file vecchi non ci sono più. */
const pezzoMancante = (e: Error) => /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(e.message)

interface Props {
  children: ReactNode
}

export class ErroreSchermata extends Component<Props, { errore: Error | null }> {
  state = { errore: null as Error | null }

  static getDerivedStateFromError(errore: Error) {
    return { errore }
  }

  componentDidCatch(errore: Error, info: ErrorInfo) {
    console.error('[schermata] errore durante il disegno', errore, info.componentStack)
  }

  render() {
    const { errore } = this.state
    if (!errore) return this.props.children
    const mancante = pezzoMancante(errore)
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {mancante
            ? "Questa parte dell'app non si è caricata: forse è appena uscito un aggiornamento, o manca la rete."
            : `Qualcosa è andato storto in questa schermata. (${errore.message})`}
        </Alert>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {!mancante && (
            <Button variant="outlined" onClick={() => this.setState({ errore: null })}>
              Riprova
            </Button>
          )}
          <Button variant="contained" onClick={() => location.reload()}>
            Ricarica l'app
          </Button>
        </Box>
      </Box>
    )
  }
}

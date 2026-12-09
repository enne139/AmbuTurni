import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
// Prima di React: trattiene l'evento di installazione del browser.
import './utils/installazione'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

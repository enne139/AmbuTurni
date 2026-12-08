import { Box } from '@mui/material'
import { ModuloCambiaPassword } from '../../componenti/Accesso'
import { useDialoghi } from '../../componenti/Dialoghi'
import { Pagina, useIndietro } from '../../componenti/Pagina'

// Cambio password volontario, da Impostazioni → Account. Il caso forzato
// usa il modulo direttamente dove serve, senza questa pagina.
export default function CambiaPassword() {
  const torna = useIndietro('/impostazioni')
  const { avvisa } = useDialoghi()
  return (
    <Pagina titolo="Cambia password" indietro="/impostazioni">
      <Box sx={{ pt: 2, maxWidth: 420 }}>
        <ModuloCambiaPassword
          forzato={false}
          fatto={() => {
            torna()
            avvisa('Password cambiata.')
          }}
        />
      </Box>
    </Pagina>
  )
}

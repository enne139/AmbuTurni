import Add from '@mui/icons-material/Add'
import MoreVert from '@mui/icons-material/MoreVert'
import QrCode2 from '@mui/icons-material/QrCode2'
import ViewWeek from '@mui/icons-material/ViewWeek'
import { Box, Card, CardActionArea, IconButton, Menu, MenuItem, Typography } from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { messaggio, useDialoghi } from '../../../componenti/Dialoghi'
import { Caricamento, Errore, Pagina } from '../../../componenti/Pagina'
import { db } from '../../../db/client'
import { useCaricamento, useDati } from '../../../dati/DatiContext'
import { deleteTessera, getTessere } from '../../../dati/helpers'
import type { Tessera } from '../../../dati/modelli'
import { etichettaTipoTessera, TIPO_TESSERA } from '../../../utils/tessere'

// Tool "Tessere" (tessere_screen.dart): solo su questo dispositivo, ma nel
// backup. Il tocco apre la tessera a schermo intero per il lettore.

export default function Tessere() {
  const navigate = useNavigate()
  const caricamento = useCaricamento(() => getTessere(db))
  return (
    <Pagina titolo="Tessere" indietro="/tools" fab={{ icona: <Add />, etichetta: 'Nuova tessera', onClick: () => void navigate('/tools/tessere/nuova') }}>
      {caricamento.stato === 'caricamento' ? (
        <Caricamento />
      ) : caricamento.stato === 'errore' ? (
        // Non "nessuna tessera": l'utente le ricreerebbe, facendo doppioni.
        <Errore errore={caricamento.errore} />
      ) : caricamento.dati.length === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center', p: 4 }}>
          Nessuna tessera. Aggiungine una col +: scansiona il codice o digitalo.
        </Typography>
      ) : (
        <Box sx={{ py: 2, pb: 10 }}>
          {caricamento.dati.map((t) => (
            <RigaTessera key={t.id} tessera={t} />
          ))}
        </Box>
      )}
    </Pagina>
  )
}

function RigaTessera({ tessera: t }: { tessera: Tessera }) {
  const navigate = useNavigate()
  const { conferma, avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  return (
    <Card sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
      <CardActionArea onClick={() => void navigate(`/tools/tessere/${t.id}`)} sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1.5 }}>
        {t.tipo === TIPO_TESSERA.qr ? <QrCode2 color="primary" /> : <ViewWeek color="primary" />}
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography>{t.nome}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14, wordBreak: 'break-all' }}>
            {etichettaTipoTessera(t.tipo)} · {t.valore}
          </Typography>
        </Box>
      </CardActionArea>
      <IconButton onClick={(e) => setMenu(e.currentTarget)} aria-label="Altro">
        <MoreVert />
      </IconButton>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setMenu(null)
            void navigate(`/tools/tessere/${t.id}/modifica`)
          }}
        >
          Modifica
        </MenuItem>
        <MenuItem
          onClick={async () => {
            setMenu(null)
            if (await conferma({ titolo: 'Eliminare la tessera?', testo: `"${t.nome}" verrà eliminata da questo dispositivo.`, conferma: 'Elimina', pericolo: true })) {
              try {
                await deleteTessera(db, t.id)
              } catch (e) {
                avvisa(`Errore durante l'eliminazione: ${messaggio(e)}`)
              }
              datiCambiati()
            }
          }}
        >
          Elimina
        </MenuItem>
      </Menu>
    </Card>
  )
}

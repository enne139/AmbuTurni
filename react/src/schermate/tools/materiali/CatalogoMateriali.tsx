import Add from '@mui/icons-material/Add'
import CloudDownloadOutlined from '@mui/icons-material/CloudDownloadOutlined'
import DeleteOutline from '@mui/icons-material/DeleteOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import { Box, Card, CircularProgress, IconButton, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { messaggio, useDialoghi } from '../../../componenti/Dialoghi'
import { Caricamento, Errore, Pagina } from '../../../componenti/Pagina'
import { db } from '../../../db/client'
import { useCaricamento, useDati } from '../../../dati/DatiContext'
import { deleteMateriale, getMateriali, saveMateriale, upsertMateriali } from '../../../dati/helpers'
import type { Materiale } from '../../../dati/modelli'
import { Backend, messaggioErroreBackend } from '../../../utils/backend'

// Catalogo materiali (materiali_screen.dart). Si creano anche al volo dal
// selettore del modulo; qui si prepara il catalogo in anticipo.

export default function CatalogoMateriali() {
  const caricamento = useCaricamento(() => getMateriali(db))
  const materiali = caricamento.stato === 'pronto' ? caricamento.dati : []
  const { datiCambiati } = useDati()
  const { chiediTesto, conferma, avvisa } = useDialoghi()
  const [scaricando, setScaricando] = useState(false)

  /** La tabella non ha UNIQUE sul nome: "Garze" e "garze" sarebbero due voci. */
  const doppione = (nome: string, eccetto?: string) => materiali.some((m) => m.id !== eccetto && m.nome.toLowerCase() === nome.toLowerCase())

  /** Scrittura nel database con l'errore mostrato: prima il rifiuto spariva senza avviso. */
  async function scrivi(f: () => Promise<unknown>) {
    try {
      await f()
    } catch (e) {
      avvisa(`Errore: ${messaggio(e)}`)
    }
    datiCambiati()
  }

  async function nome(titolo: string, valore = ''): Promise<string | null> {
    const v = await chiediTesto({ titolo, campi: [{ etichetta: 'Nome', valore, obbligatorio: true }], conferma: 'Salva' })
    return v?.[0] || null
  }

  async function aggiungi() {
    const n = await nome('Nuovo materiale')
    if (!n) return
    if (doppione(n)) return avvisa(`"${n}" è già nel catalogo`)
    await scrivi(() => saveMateriale(db, n))
  }

  async function rinomina(m: Materiale) {
    const n = await nome('Rinomina materiale', m.nome)
    if (!n) return
    if (doppione(n, m.id)) return avvisa(`"${n}" è già nel catalogo`)
    await scrivi(() => saveMateriale(db, n, m.id))
  }

  async function elimina(m: Materiale) {
    const ok = await conferma({
      titolo: 'Elimina materiale',
      testo: `Eliminare "${m.nome}" dal catalogo? Vengono eliminati anche gli eventuali utilizzi registrati per questo materiale.`,
      conferma: 'Elimina',
      pericolo: true,
    })
    if (!ok) return
    await scrivi(() => deleteMateriale(db, m.id))
  }

  /** Catalogo condiviso dal backend, unito per nome: comodo su un dispositivo nuovo. */
  async function scarica() {
    setScaricando(true)
    try {
      const esito = await upsertMateriali(db, await new Backend().getMateriali())
      datiCambiati()
      avvisa(`${esito.creati} nuovi materiali dal backend condiviso.${esito.scartati ? ` (${esito.scartati} scartati)` : ''}`)
    } catch (e) {
      avvisa(messaggioErroreBackend(e))
    } finally {
      setScaricando(false)
    }
  }

  return (
    <Pagina
      titolo="Catalogo materiali"
      indietro="/tools/materiali-usati"
      azioni={
        scaricando ? (
          <CircularProgress size={20} sx={{ mx: 1.5 }} />
        ) : (
          <Tooltip title="Scarica dal backend condiviso">
            <IconButton onClick={() => void scarica()}>
              <CloudDownloadOutlined />
            </IconButton>
          </Tooltip>
        )
      }
      fab={{ icona: <Add />, etichetta: 'Nuovo materiale', onClick: () => void aggiungi() }}
    >
      {caricamento.stato === 'caricamento' ? (
        <Caricamento />
      ) : caricamento.stato === 'errore' ? (
        // Non "catalogo vuoto": si riscaricherebbe o riscriverebbe tutto.
        <Errore errore={caricamento.errore} />
      ) : materiali.length === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center', pt: 8 }}>
          Nessun materiale nel catalogo
        </Typography>
      ) : (
        <Box sx={{ pt: 1, pb: 10 }}>
          {materiali.map((m) => (
            <Card key={m.id} sx={{ mb: 1, display: 'flex', alignItems: 'center', pl: 2, pr: 0.5, py: 0.5 }}>
              <Typography sx={{ flexGrow: 1 }}>{m.nome}</Typography>
              <Tooltip title="Rinomina">
                <IconButton onClick={() => void rinomina(m)}>
                  <EditOutlined sx={{ fontSize: 20 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Elimina">
                <IconButton onClick={() => void elimina(m)}>
                  <DeleteOutline sx={{ fontSize: 20 }} />
                </IconButton>
              </Tooltip>
            </Card>
          ))}
        </Box>
      )}
    </Pagina>
  )
}

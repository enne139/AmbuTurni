import Backup from '@mui/icons-material/Backup'
import Download from '@mui/icons-material/Download'
import History from '@mui/icons-material/History'
import TableChartOutlined from '@mui/icons-material/TableChartOutlined'
import TableRowsOutlined from '@mui/icons-material/TableRowsOutlined'
import UploadFile from '@mui/icons-material/UploadFile'
import {
  Button,
  LinearProgress,
  Stack
  } from '@mui/material'
import { useEffect, useState } from 'react'
import { esportaBackup, importaBackup } from '../../backup/backup'
import { esportaSemplificato, esportaServiziCsv } from '../../backup/esportazioni'
import { timestampFile } from '../../backup/formato'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Sezione } from '../../componenti/Sezione'
import { datiFlutterPresenti, db, importaDatiFlutter } from '../../db/client'
import { useDati } from '../../dati/DatiContext'
import { salvaFile, scegliFile } from '../../utils/file'

// Sezione Backup delle Impostazioni: esporta e importa i dati, le
// esportazioni semplificate e il passaggio dei dati dalla versione Flutter.

export function SezioneBackup({ ricaricaPreferenze }: { ricaricaPreferenze: () => void }) {
  const { conferma, avvisa } = useDialoghi()
  // I file esportati non sono cifrati (devono restare leggibili anche dalla
  // versione Flutter e da Excel): prima di salvarli si ricorda cosa c'è
  // dentro, perché un file mandato in chat gira in chiaro.
  const confermaDatiPersonali = () =>
    conferma({
      titolo: 'Il file contiene dati personali',
      testo:
        "Dentro ci sono i servizi, con sesso, età e descrizione dei pazienti, e i nomi dei volontari. Chi ha il file legge tutto: tienilo in un posto solo tuo e non mandarlo in chat o per email.",
      conferma: 'Esporta',
    })
  const { datiCambiati } = useDati()
  const [occupato, setOccupato] = useState(false)
  // Dati della versione Flutter nello stesso browser: al primo avvio si
  // importano da soli, dopo solo da qui (sostituiscono tutto).
  const [conFlutter, setConFlutter] = useState(false)
  useEffect(() => {
    datiFlutterPresenti().then(setConFlutter, () => {})
  }, [])

  async function importaFlutter() {
    const ok = await conferma({
      titolo: 'Importa dalla versione precedente',
      testo:
        "Sostituisce TUTTI i dati di questa versione con quelli della versione precedente salvati in questo browser. Se vuoi tenere quelli di adesso, prima esporta un backup.\n\nContinuare?",
      conferma: 'Importa',
      pericolo: true,
    })
    if (!ok) return
    await lavoro(async () => {
      await importaDatiFlutter()
      // Tutto è cambiato sotto l'app (anagrafiche, liste, stato salvato):
      // si riparte da capo come a un avvio.
      location.reload()
      return null
    })
  }

  async function lavoro(f: () => Promise<string | null>) {
    setOccupato(true)
    try {
      const esito = await f()
      if (esito) avvisa(esito)
    } catch (e) {
      avvisa(`Errore: ${messaggio(e)}`)
    } finally {
      setOccupato(false)
    }
  }

  async function importa() {
    // L'import cancella tutto: prima la conferma, poi la scelta del file.
    const ok = await conferma({
      titolo: 'Importa backup',
      testo: "L'import sovrascrive TUTTI i dati locali con quelli del file scelto. Questa operazione non è reversibile.\n\nContinuare?",
      conferma: 'Importa',
      pericolo: true,
    })
    if (!ok) return
    const testo = await scegliFile()
    if (testo === null) {
      avvisa('Import annullato.')
      return
    }
    await lavoro(async () => {
      const esito = await importaBackup(db, testo)
      datiCambiati()
      ricaricaPreferenze()
      return esito
    })
  }

  const secondario = { justifyContent: 'flex-start', color: 'text.secondary', borderColor: 'divider' }
  return (
    <Sezione icona={<Backup />} titolo="Backup / Ripristino">
      {occupato ? (
        <LinearProgress sx={{ my: 1 }} />
      ) : (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1.5}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<UploadFile />}
              onClick={async () => {
                if (!(await confermaDatiPersonali())) return
                void lavoro(async () => {
                  salvaFile(await esportaBackup(db), `ambuturni_backup_${timestampFile()}.json`)
                  return 'Backup salvato.'
                })
              }}
            >
              Esporta JSON
            </Button>
            <Button fullWidth variant="outlined" startIcon={<Download />} onClick={importa} sx={{ color: 'text.secondary', borderColor: 'divider' }}>
              Importa JSON
            </Button>
          </Stack>
          <Button
            variant="outlined"
            startIcon={<TableRowsOutlined />}
            sx={secondario}
            onClick={async () => {
              if (!(await confermaDatiPersonali())) return
              void lavoro(async () => {
                const { contenuto, nome } = await esportaSemplificato(db)
                salvaFile(contenuto, nome)
                return 'Export leggibile salvato.'
              })
            }}
          >
            Esporta JSON leggibile (turni e assistenze)
          </Button>
          <Button
            variant="outlined"
            startIcon={<TableChartOutlined />}
            sx={secondario}
            onClick={async () => {
              if (!(await confermaDatiPersonali())) return
              void lavoro(async () => {
                const { contenuto, nome } = await esportaServiziCsv(db)
                salvaFile(contenuto, nome, 'text/csv;charset=utf-8')
                return 'Servizi esportati in CSV.'
              })
            }}
          >
            Esporta servizi in CSV (Excel)
          </Button>
          {conFlutter && (
            <Button variant="outlined" startIcon={<History />} sx={secondario} onClick={() => void importaFlutter()}>
              Importa dalla versione precedente
            </Button>
          )}
        </Stack>
      )}
    </Sezione>
  )
}

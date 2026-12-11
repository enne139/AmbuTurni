import ChevronRight from '@mui/icons-material/ChevronRight'
import HandymanOutlined from '@mui/icons-material/HandymanOutlined'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import PrivacyTipOutlined from '@mui/icons-material/PrivacyTipOutlined'
import InstallMobileOutlined from '@mui/icons-material/InstallMobileOutlined'
import IosShare from '@mui/icons-material/IosShare'
import PaletteOutlined from '@mui/icons-material/PaletteOutlined'
import SchoolOutlined from '@mui/icons-material/SchoolOutlined'
import Tune from '@mui/icons-material/Tune'
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Pagina } from '../../componenti/Pagina'
import { RigaInterruttore, Sezione, SezioneApribile, SezioneLink } from '../../componenti/Sezione'
import type { StatoDb } from '../../db/worker'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useStatoApp, type PaginaPrincipale } from '../../stato/StatoApp'
import { TOOLS_DISPONIBILI } from '../../stato/tools'
import type { ModalitaTema } from '../../tema'
import { installa, useInstallazione } from '../../utils/installazione'
import { SezioneBackup } from './SezioneBackup'
import { SezioneAccount, SezioneBackend } from './SezioneServer'

// Impostazioni (impostazioni_screen.dart): backup, navigazione, aspetto,
// campi dei servizi, tool attivi, backend condiviso e account.

interface Props {
  statoDb: StatoDb
  modalitaTema: ModalitaTema
  cambiaModalitaTema: (m: ModalitaTema) => void
  ricaricaPreferenze: () => void
}

export default function Impostazioni(p: Props) {
  const navigate = useNavigate()
  const anag = useAnagrafiche()
  const { toolAttivo } = useStatoApp()
  const visibili = anag.campiServizio.filter((c) => c.visibile).length
  const attivi = TOOLS_DISPONIBILI.filter((t) => toolAttivo(t.id)).length
  return (
    <Pagina titolo="Impostazioni" piena>
      <Box sx={{ py: 1, maxWidth: 760, width: '100%', mx: 'auto' }}>
        {!p.statoDb.persistente && (
          <Alert severity="warning" sx={{ mx: 2, mb: 1 }}>
            Questo browser non può salvare i dati: alla chiusura spariscono. Esporta un backup prima di uscire.
          </Alert>
        )}
        {p.statoDb.persistente && <AvvisoSpazio />}
        <SezioneInstallazione />
        <SezioneBackup ricaricaPreferenze={p.ricaricaPreferenze} />
        <Divider sx={{ my: 1.5 }} />
        <SezioneNavigazione />
        <Divider sx={{ my: 1.5 }} />
        <SezioneApribile icona={<PaletteOutlined />} titolo="Aspetto">
          <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
            "Sistema" segue il tema chiaro/scuro del device.
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={p.modalitaTema}
            onChange={(_, v: ModalitaTema | null) => v && p.cambiaModalitaTema(v)}
          >
            <ToggleButton value="sistema">Sistema</ToggleButton>
            <ToggleButton value="chiaro">Chiaro</ToggleButton>
            <ToggleButton value="scuro">Scuro</ToggleButton>
          </ToggleButtonGroup>
        </SezioneApribile>
        <Divider sx={{ my: 1.5 }} />
        {/* Pagina sua: ogni campo ha nome, tipo, valori e colori, troppo per stare qui. */}
        <SezioneLink
          icona={<Tune />}
          titolo="Campi dei servizi"
          contatore={`${visibili}/${anag.campiServizio.length}`}
          onClick={() => void navigate('/impostazioni/campi')}
        />
        <Divider sx={{ my: 1.5 }} />
        <SezioneTools contatore={`${attivi}/${TOOLS_DISPONIBILI.length}`} />
        <Divider sx={{ my: 1.5 }} />
        <SezioneBackend />
        <Divider sx={{ my: 1.5 }} />
        <SezioneAccount />
        <Divider sx={{ my: 1.5 }} />
        <SezioneLink icona={<PrivacyTipOutlined />} titolo="Privacy" onClick={() => void navigate('/impostazioni/privacy')} />
        <Divider sx={{ my: 1.5 }} />
        <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 12, py: 1 }}>
          AmbuTurni v{__VERSIONE_APP__} (React) · SQLite {p.statoDb.versioneSqlite}
        </Typography>
      </Box>
    </Pagina>
  )
}

/**
 * Il browser può cancellare i dati quando resta senza spazio, se non ha
 * concesso la persistenza (chiesta all'avvio in App.tsx). Per le app
 * installate di solito la concede.
 */
function AvvisoSpazio() {
  const [persistiti, setPersistiti] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistiti, () => {})
  }, [])
  if (persistiti !== false) return null
  return (
    <Alert severity="info" sx={{ mx: 2, mb: 1 }}>
      Il browser potrebbe cancellare i dati di AmbuTurni se resta senza spazio. Installa l'app ed esporta ogni tanto un
      backup.
    </Alert>
  )
}

/**
 * Installazione come app, in cima perché è la prima cosa da fare sul
 * telefono. Si vede solo nel browser quando installare si può: aperta come
 * app, o in un browser che non lo permette, la sezione non c'è.
 */
function SezioneInstallazione() {
  const stato = useInstallazione()
  if (stato === 'nessuna') return null
  return (
    <>
      <Sezione icona={<InstallMobileOutlined />} titolo="Installa l'app">
        <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
          Aperta dall'icona, AmbuTurni si apre a schermo intero e funziona anche senza rete.
        </Typography>
        {stato === 'pronta' ? (
          <Button fullWidth variant="contained" startIcon={<InstallMobileOutlined />} onClick={() => void installa()}>
            Installa AmbuTurni
          </Button>
        ) : (
          <Typography sx={{ fontSize: 14 }}>
            In Safari tocca <IosShare sx={{ fontSize: 18, verticalAlign: 'text-bottom' }} /> Condividi, poi «Aggiungi alla schermata Home».
          </Typography>
        )}
      </Sezione>
      <Divider sx={{ my: 1.5 }} />
    </>
  )
}

function SezioneNavigazione() {
  const s = useStatoApp()
  const n = s.navigazione
  return (
    <SezioneApribile icona={<HomeOutlined />} titolo="Navigazione">
      <Typography color="text.secondary" sx={{ fontSize: 13, mb: 1 }}>
        Pagina principale
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={n.paginaPrincipale}
        onChange={(_, v: PaginaPrincipale | null) => v && s.setPaginaPrincipale(v)}
      >
        <ToggleButton value="attivita" disabled={!n.attivitaStatisticheAttive}>
          Turni/Assistenze
        </ToggleButton>
        <ToggleButton value="tools">Tools</ToggleButton>
        <ToggleButton value="piano_turni" disabled={!n.pianoTurniInNavbar}>
          Piano turni
        </ToggleButton>
      </ToggleButtonGroup>
      <Box sx={{ mt: 1.5 }}>
        <RigaInterruttore
          titolo="Attività e Statistiche"
          testo="Disattiva se non usi la gestione turni/assistenze di questa app: nasconde anche le Statistiche, che le riguardano."
          valore={n.attivitaStatisticheAttive}
          onChange={s.setAttivitaStatisticheAttive}
        />
        <RigaInterruttore
          titolo="Piano turni nella barra di navigazione"
          testo="Sposta il tool Piano turni dalla tab Tools a una voce propria in basso, e lo imposta come pagina principale."
          valore={n.pianoTurniInNavbar}
          onChange={s.setPianoTurniInNavbar}
        />
        <ButtonBase onClick={s.richiediTutorial} sx={{ width: '100%', display: 'flex', gap: 1.5, py: 1.25, justifyContent: 'flex-start' }}>
          <SchoolOutlined sx={{ color: 'text.secondary' }} />
          <Typography sx={{ flexGrow: 1, fontSize: 14, textAlign: 'left' }}>Rivedi il tutorial di navigazione</Typography>
          <ChevronRight sx={{ color: 'text.disabled' }} />
        </ButtonBase>
      </Box>
    </SezioneApribile>
  )
}

function SezioneTools({ contatore }: { contatore: string }) {
  const { toolAttivo, setToolAttivo } = useStatoApp()
  return (
    <SezioneApribile icona={<HandymanOutlined />} titolo="Tools attivi" contatore={contatore}>
      {TOOLS_DISPONIBILI.map((t) => (
        <RigaInterruttore
          key={t.id}
          icona={t.icona}
          titolo={t.titolo}
          testo={t.sottotitolo}
          valore={toolAttivo(t.id)}
          onChange={(v) => setToolAttivo(t.id, v)}
        />
      ))}
    </SezioneApribile>
  )
}

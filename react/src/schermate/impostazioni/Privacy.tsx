import { Box, Link, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { Pagina } from '../../componenti/Pagina'

// Informativa privacy (art. 13 GDPR), da Impostazioni e dal modulo di
// accesso. Descrive cosa fa davvero l'app: se cambia dove vanno i dati
// (server, servizi esterni, log), va aggiornata insieme al codice.

/**
 * Da completare prima di pubblicare: chi risponde dei dati, come lo si
 * contatta e per quanto restano i log del server (dipende dal VPS, non da
 * questo repo).
 */
const TITOLARE = '[nome e cognome del titolare]'
const EMAIL = '[indirizzo email per le richieste sui dati]'
const DURATA_LOG = '[per quanto restano i log, per esempio 14 giorni]'
const AGGIORNATA = '11 dicembre 2026'

function Titolo({ children }: { children: ReactNode }) {
  return (
    <Typography component="h2" color="primary" sx={{ fontWeight: 600, fontSize: 15, mt: 3, mb: 1 }}>
      {children}
    </Typography>
  )
}

function Testo({ children }: { children: ReactNode }) {
  return <Typography sx={{ fontSize: 14, mb: 1.25, lineHeight: 1.55 }}>{children}</Typography>
}

function Esterno({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </Link>
  )
}

export default function Privacy() {
  return (
    <Pagina titolo="Privacy" indietro="/impostazioni">
      <Box sx={{ pt: 1, pb: 4, maxWidth: 680 }}>
        <Testo>
          AmbuTurni serve ai volontari per segnare turni, servizi e assistenze in ambulanza. Questa pagina dice quali dati
          usa, dove finiscono e come chiederne conto.
        </Testo>

        <Titolo>Chi tratta i dati</Titolo>
        <Testo>
          Il titolare del trattamento è {TITOLARE}, che gestisce il server di AmbuTurni. Per qualunque richiesta sui tuoi
          dati scrivi a {EMAIL}.
        </Testo>

        <Titolo>Dati che restano sul tuo dispositivo</Titolo>
        <Testo>
          Turni, assistenze e servizi (compresi sesso, età e descrizione delle persone soccorse), persone, ospedali, note,
          materiali, tessere e preferenze sono salvati solo in questo browser o in questa app. Non arrivano al server e
          nessuno, nemmeno il titolare, li può leggere.
        </Testo>
        <Testo>
          Se esporti un backup o un file CSV, il file è tuo e non è cifrato: tienilo in un posto solo tuo. Se cancelli i
          dati del browser o disinstalli l'app, questi dati spariscono.
        </Testo>

        <Titolo>Dati sul server</Titolo>
        <Testo>Il server riceve dati solo quando usi le funzioni condivise:</Testo>
        <Box component="ul" sx={{ mt: 0, pl: 3, '& li': { fontSize: 14, mb: 1, lineHeight: 1.55 } }}>
          <li>
            <strong>Account:</strong> nome utente e password, salvata solo come impronta (bcrypt) da cui non si risale alla
            password. Serve per comunicati, formazione, materiali condivisi e fogli del piano turni. Resta finché l'account
            esiste.
          </li>
          <li>
            <strong>Materiali usati condivisi:</strong> materiale, quantità, posizione, mezzo, note e il nome utente di chi
            li ha scritti. Restano finché qualcuno non li toglie dall'elenco.
          </li>
          <li>
            <strong>Registri tecnici (log):</strong> indirizzo IP, data e ora, indirizzo richiesto e tentativi di accesso,
            per la sicurezza del servizio e per bloccare chi prova password a caso. Restano {DURATA_LOG}.
          </li>
          <li>
            <strong>Calendario:</strong> quando aggiungi i turni al calendario del telefono, il file passa dal server e torna
            indietro. Il server non lo salva e non lo scrive nei log.
          </li>
          <li>
            <strong>Fogli del piano turni:</strong> il server conserva i link ai fogli Google del piano turni, visibili solo
            a chi ha un account. I fogli stanno su Google e li gestisce l'associazione.
          </li>
        </Box>
        <Testo>
          Questi dati servono a darti il servizio che chiedi (art. 6.1.b del GDPR) e a tenerlo sicuro (legittimo interesse,
          art. 6.1.f). Non si usano per altro, non si vendono e non si passano a nessuno.
        </Testo>

        <Titolo>Servizi esterni</Titolo>
        <Testo>Alcune funzioni chiedono dati a servizi di altri, che ricevono il tuo indirizzo IP:</Testo>
        <Box component="ul" sx={{ mt: 0, pl: 3, '& li': { fontSize: 14, mb: 1, lineHeight: 1.55 } }}>
          <li>
            <strong>Google</strong>, per scaricare il foglio del piano turni: riceve il codice del foglio (
            <Esterno href="https://policies.google.com/privacy">privacy di Google</Esterno>).
          </li>
          <li>
            <strong>OpenStreetMap</strong>, per la mappa degli ospedali: riceve la zona della mappa che guardi; e{' '}
            <strong>Nominatim</strong> (sempre OpenStreetMap), per trovare le coordinate di un ospedale: riceve il suo
            indirizzo (<Esterno href="https://osmfoundation.org/wiki/Privacy_Policy">privacy di OpenStreetMap</Esterno>).
          </li>
        </Box>
        <Testo>Nessuno di questi servizi riceve dati dei volontari o delle persone soccorse.</Testo>

        <Titolo>Cookie e memoria del browser</Titolo>
        <Testo>
          AmbuTurni non usa cookie di profilazione, pubblicità o statistiche. La memoria del browser serve solo a far
          funzionare l'app: i tuoi dati, le preferenze e l'accesso al server.
        </Testo>

        <Titolo>I tuoi diritti</Titolo>
        <Testo>
          Puoi chiedere di vedere i dati che il server ha su di te, di correggerli o cancellarli (anche l'account), di
          limitarne l'uso, di opporti o di averne una copia, scrivendo a {EMAIL}. Puoi anche fare reclamo al{' '}
          <Esterno href="https://www.garanteprivacy.it">Garante per la protezione dei dati personali</Esterno>.
        </Testo>

        <Typography color="text.disabled" sx={{ fontSize: 12, mt: 3 }}>
          Ultimo aggiornamento: {AGGIORNATA}.
        </Typography>
      </Box>
    </Pagina>
  )
}

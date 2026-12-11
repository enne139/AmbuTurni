import Business from '@mui/icons-material/Business'
import Label from '@mui/icons-material/Label'
import LocalHospital from '@mui/icons-material/LocalHospital'
import People from '@mui/icons-material/People'
import {
  Box,
  Divider
  } from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { esportaOspedali, importaOspedali } from '../../backup/ospedali'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Pagina } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { useDati } from '../../dati/DatiContext'
import {
  aggiornaGeocodingOspedale,
  deleteAssociazione,
  deleteOspedale,
  deletePersona,
  saveAssociazione,
  saveOspedale,
  savePersona,
  saveTipologiaTurno,
  spostaTipologia,
} from '../../dati/helpers'
import { nomeCompleto, type Ospedale, type Persona } from '../../dati/modelli'
import { salvaFile, scegliFile } from '../../utils/file'
import { geocodifica } from '../../utils/geocoding'
import { SezioneAnag } from './SezioneAnag'
import { DialogoNomeColore, type DialogoColore } from './DialogoNomeColore'

// Anagrafiche (anagrafiche_screen.dart): associazioni, persone, ospedali e
// tipologie turno. Ogni sezione è chiusa all'apertura e ha la sua ricerca.

/** Ultimo salvataggio di ogni ospedale: un geocoding partito prima non scrive più. */
const geocodingInCorso = new Map<string, number>()

/** Numero da un testo con la virgola o col punto; null se vuoto o non valido. */
function numeroCoordinata(testo: string): number | null {
  if (!testo) return null
  const n = Number(testo.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Le due coordinate insieme e nei limiti, oppure tutte e due vuote. */
function erroreCoordinate(latTesto: string, lngTesto: string): string | null {
  if (!latTesto && !lngTesto) return null
  const lat = numeroCoordinata(latTesto)
  const lng = numeroCoordinata(lngTesto)
  if (lat === null || lng === null) return 'Scrivi tutte e due le coordinate (per esempio 45,07 e 7,68), oppure lasciale vuote.'
  if (Math.abs(lat) > 90) return 'La latitudine va da -90 a 90.'
  if (Math.abs(lng) > 180) return 'La longitudine va da -180 a 180.'
  return null
}

export default function Anagrafiche() {
  const anag = useAnagrafiche()
  const navigate = useNavigate()
  const { datiCambiati } = useDati()
  const { conferma, chiediTesto, avvisa } = useDialoghi()
  const [dialogoColore, setDialogoColore] = useState<DialogoColore | null>(null)

  /** Salva e traduce l'errore di nome doppio in un messaggio chiaro. */
  async function prova(f: () => Promise<unknown>, doppio = 'Esiste già un elemento con questo nome.') {
    try {
      await f()
      datiCambiati()
      return true
    } catch (e) {
      avvisa(messaggio(e).includes('UNIQUE constraint failed') ? doppio : `Errore durante il salvataggio: ${messaggio(e)}`)
      return false
    }
  }

  async function dialogoPersona(p: Persona | null) {
    const v = await chiediTesto({
      titolo: p ? 'Modifica persona' : 'Nuova persona',
      campi: [
        { etichetta: 'Cognome', valore: p?.cognome, obbligatorio: true },
        { etichetta: 'Nome', valore: p?.nome, obbligatorio: true },
      ],
    })
    if (v) await prova(() => savePersona(db, v[0], v[1], p?.id ?? null))
  }

  async function dialogoOspedale(o: Ospedale | null) {
    // Coordinate e regione sempre vuote all'apertura, col valore attuale come
    // suggerimento: se fossero precompilate, cambiare solo l'indirizzo
    // sembrerebbe un inserimento a mano e il geocoding non ripartirebbe più.
    const v = await chiediTesto({
      titolo: o ? 'Modifica ospedale' : 'Nuovo ospedale',
      campi: [
        { etichetta: 'Nome', valore: o?.nome, obbligatorio: true },
        { etichetta: 'Via (opzionale)', valore: o?.via ?? '' },
        { etichetta: 'Città (opzionale)', valore: o?.citta ?? '' },
        { etichetta: 'Regione (opzionale)', segnaposto: o?.regione ?? undefined },
        { etichetta: 'Latitudine', segnaposto: o?.lat?.toString(), decimale: true },
        {
          etichetta: 'Longitudine',
          segnaposto: o?.lng?.toString(),
          decimale: true,
          aiuto: "Lascia vuoti per calcolarli automaticamente dall'indirizzo.",
        },
      ],
      valida: ([, , , , latTesto, lngTesto]) => erroreCoordinate(latTesto, lngTesto),
    })
    if (!v) return
    const [nome, via, citta, regione, latTesto, lngTesto] = v
    let id = ''
    const ok = await prova(async () => {
      id = await saveOspedale(db, { nome, via: via || null, citta: citta || null }, o?.id ?? null)
    }, 'Esiste già un ospedale con questo nome.')
    if (!ok) return
    // Ogni salvataggio annulla il geocoding ancora in corso per lo stesso
    // ospedale: arrivando dopo, sovrascriveva le coordinate scritte a mano.
    const generazione = (geocodingInCorso.get(id) ?? 0) + 1
    geocodingInCorso.set(id, generazione)
    // Coordinate e regione scritte a mano vincono sul geocoding, che allora
    // si salta del tutto. Virgola o punto vanno bene tutti e due.
    const lat = numeroCoordinata(latTesto)
    const lng = numeroCoordinata(lngTesto)
    if (lat !== null || lng !== null || regione) {
      await aggiornaGeocodingOspedale(db, id, { lat, lng, regione: regione || null })
      datiCambiati()
    } else if (via && (!o || via !== (o.via ?? '') || (citta || null) !== o.citta)) {
      // In sottofondo e solo se l'indirizzo è nuovo o cambiato: non blocca
      // il salvataggio e non chiede a Nominatim a ogni ritocco del nome.
      void geocodifica([via, citta].filter(Boolean).join(', ')).then(async (c) => {
        if (!c || geocodingInCorso.get(id) !== generazione) return
        await aggiornaGeocodingOspedale(db, id, c)
        datiCambiati()
      })
    }
  }

  async function esporta() {
    try {
      const { contenuto, nome } = await esportaOspedali(db)
      salvaFile(contenuto, nome)
      avvisa('Ospedali esportati.')
    } catch (e) {
      avvisa(`Errore export: ${messaggio(e)}`)
    }
  }

  async function importa() {
    const ok = await conferma({
      titolo: 'Importa ospedali',
      testo:
        'Aggiunge o aggiorna gli ospedali del file scelto (in base al nome). Il resto dei dati e gli ospedali non presenti nel file restano invariati.',
      conferma: 'Importa',
    })
    if (!ok) return
    const testo = await scegliFile()
    if (testo === null) {
      avvisa('Import annullato.')
      return
    }
    avvisa(await importaOspedali(db, testo))
    datiCambiati()
  }

  return (
    <Pagina titolo="Anagrafiche" indietro="/attivita" piena>
      <Box sx={{ py: 1, maxWidth: 760, width: '100%', mx: 'auto' }}>
        <SezioneAnag
          titolo="Associazioni"
          icona={<Business />}
          voci={anag.associazioni}
          etichetta={(a) => a.nome}
          colore={(a) => a.colore}
          conteggio={(a) => anag.conteggioAssociazioni.get(a.id) ?? 0}
          spiegaConteggio="Turni e assistenze registrati"
          onAggiungi={() =>
            setDialogoColore({
              titolo: 'Nuova associazione',
              nome: '',
              colore: null,
              salva: async (nome, colore) => void (await prova(() => saveAssociazione(db, nome, colore))),
            })
          }
          onModifica={(a) =>
            setDialogoColore({
              titolo: 'Modifica associazione',
              nome: a.nome,
              colore: a.colore,
              salva: async (nome, colore) => void (await prova(() => saveAssociazione(db, nome, colore, a.id))),
            })
          }
          onElimina={(a) => deleteAssociazione(db, a.id)}
          vincolo="è usata da turni o assistenze esistenti."
        />
        <Divider />
        <SezioneAnag
          titolo="Persone"
          icona={<People />}
          voci={anag.persone}
          etichetta={nomeCompleto}
          conteggio={(p) => anag.conteggioPersone.get(p.id) ?? 0}
          spiegaConteggio="Turni e assistenze in cui è in equipaggio"
          onAggiungi={() => void dialogoPersona(null)}
          onModifica={(p) => void dialogoPersona(p)}
          onVedi={(p) => void navigate(`/anagrafiche/persone/${p.id}`)}
          onElimina={(p) => deletePersona(db, p.id)}
          vincolo="fa parte dell'equipaggio di turni o assistenze esistenti."
        />
        <Divider />
        <SezioneAnag
          titolo="Ospedali"
          icona={<LocalHospital />}
          voci={anag.ospedali}
          etichetta={(o) => o.nome}
          secondaria={(o) => o.citta}
          conteggio={(o) => anag.conteggioOspedali.get(o.id) ?? 0}
          spiegaConteggio="Turni in cui compare"
          onAggiungi={() => void dialogoOspedale(null)}
          onModifica={(o) => void dialogoOspedale(o)}
          onVedi={(o) => void navigate(`/anagrafiche/ospedali/${o.id}`)}
          onElimina={(o) => deleteOspedale(db, o.id)}
          vincolo="è usato da servizi di turni esistenti."
          onEsporta={esporta}
          onImporta={importa}
        />
        <Divider />
        <SezioneAnag
          titolo="Tipologie turno"
          icona={<Label />}
          voci={anag.tipologie}
          etichetta={(t) => t.nome}
          colore={(t) => t.colore}
          conteggio={(t) => anag.conteggioTipologie.get(t.id) ?? 0}
          spiegaConteggio="Turni con questa tipologia"
          onAggiungi={() =>
            setDialogoColore({
              titolo: 'Nuova tipologia',
              nome: '',
              colore: null,
              salva: async (nome, colore) => void (await prova(() => saveTipologiaTurno(db, nome, colore))),
            })
          }
          onModifica={(t) =>
            setDialogoColore({
              titolo: 'Modifica tipologia',
              nome: t.nome,
              colore: t.colore,
              salva: async (nome, colore) => void (await prova(() => saveTipologiaTurno(db, nome, colore, t.id))),
            })
          }
          // Le tipologie non si eliminano, come nella versione Flutter.
          onSposta={async (da, a) => {
            await spostaTipologia(db, da, a)
            datiCambiati()
          }}
        />
      </Box>
      {dialogoColore && <DialogoNomeColore {...dialogoColore} chiudi={() => setDialogoColore(null)} />}
    </Pagina>
  )
}

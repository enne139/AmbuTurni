import AddCircleOutline from '@mui/icons-material/AddCircleOutlined'
import Check from '@mui/icons-material/Check'
import GroupsOutlined from '@mui/icons-material/GroupsOutlined'
import RemoveCircleOutline from '@mui/icons-material/RemoveCircleOutlined'
import { Box, Chip, CircularProgress, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router'
import { messaggio, useDialoghi } from '../../../componenti/Dialoghi'
import { Caricamento, Errore, Pagina, useIndietro } from '../../../componenti/Pagina'
import { SelettoreMateriale } from '../../../componenti/Selettori'
import { db } from '../../../db/client'
import { useCaricamento, useDati } from '../../../dati/DatiContext'
import { getMateriali, getMaterialiUsati, nuovoId, saveMaterialeUsato, upsertMateriali } from '../../../dati/helpers'
import { POSIZIONI_MATERIALE, type Materiale, type MaterialeUsato } from '../../../dati/modelli'
import { useStatoApp } from '../../../stato/StatoApp'
import { COLORI } from '../../../tema'
import {
  Backend,
  datiMaterialeCondiviso,
  ErroreBackend,
  messaggioErroreBackend,
  NonAutorizzato,
  NonTrovato,
  type MaterialeCondiviso,
} from '../../../utils/backend'
import { mezziInCache } from './MaterialiUsati'

// Modulo di un materiale usato (materiale_usato_form.dart). Dove vive lo
// decide la lista: un nuovo va dove dice "Condividi" (?condiviso=1), uno
// esistente resta dov'è (/tools/materiali-usati/:id o /condivisi/:id).

interface Iniziale {
  locale: MaterialeUsato | null
  condiviso: MaterialeCondiviso | null
  materiali: Materiale[]
  /** Id locale del materiale scelto: per un condiviso si cerca per nome. */
  materialeId: string | null
}

export default function FormMaterialeUsato({ condiviso: suCondiviso = false }: { condiviso?: boolean }) {
  const { id } = useParams()
  const location = useLocation()
  const { account } = useStatoApp()
  const statoNav = location.state as { condiviso?: MaterialeCondiviso } | null

  const caricamento = useCaricamento(async (): Promise<Iniziale> => {
    let locale: MaterialeUsato | null = null
    let condiviso: MaterialeCondiviso | null = null
    if (id && !suCondiviso) {
      locale = (await getMaterialiUsati(db)).find((m) => m.id === id) ?? null
      if (!locale) throw new Error('Materiale non trovato.')
    }
    if (id && suCondiviso) {
      // Aperto da un link o dopo una ricarica: il materiale si rilegge dal server.
      condiviso = statoNav?.condiviso ?? null
      if (!condiviso && account.token) condiviso = (await new Backend().getMaterialiCondivisi(account.token)).find((m) => m.id === id) ?? null
      if (!condiviso) throw new Error('Materiale non trovato: forse è già stato ripristinato.')
    }
    let materiali = await getMateriali(db)
    let materialeId = locale?.materiale_id ?? null
    if (condiviso) {
      // Un condiviso porta solo il NOME (gli id dei cataloghi sono diversi
      // su ogni dispositivo). Se qui manca, lo si aggiunge al catalogo.
      const nome = condiviso.materiale.toLowerCase()
      if (!materiali.some((m) => m.nome.toLowerCase() === nome)) {
        await upsertMateriali(db, [condiviso.materiale])
        materiali = await getMateriali(db)
      }
      materialeId = materiali.find((m) => m.nome.toLowerCase() === nome)?.id ?? null
    }
    return { locale, condiviso, materiali, materialeId }
  }, [id, suCondiviso])

  const titolo = id ? 'Modifica materiale usato' : 'Materiale usato'
  // Il catalogo si ricarica quando si crea un materiale dal selettore:
  // il modulo resta montato, i valori scritti non si perdono.
  if (caricamento.stato === 'caricamento') {
    return (
      <Pagina titolo={titolo} indietro="/tools/materiali-usati">
        <Caricamento />
      </Pagina>
    )
  }
  if (caricamento.stato === 'errore') {
    return (
      <Pagina titolo={titolo} indietro="/tools/materiali-usati">
        <Errore errore={caricamento.errore} />
      </Pagina>
    )
  }
  return <Modulo key={id ?? 'nuovo'} titolo={titolo} iniziale={caricamento.dati} />
}

function Modulo({ titolo, iniziale }: { titolo: string; iniziale: Iniziale }) {
  const [parametri] = useSearchParams()
  const location = useLocation()
  const { account, logout } = useStatoApp()
  const { datiCambiati } = useDati()
  const { avvisa } = useDialoghi()
  const torna = useIndietro('/tools/materiali-usati')
  const { locale, condiviso } = iniziale
  const inModifica = locale !== null || condiviso !== null
  // Condiviso: in modifica se lo è già, da nuovo se l'ha chiesto la lista.
  const suServer = condiviso !== null || (!inModifica && parametri.get('condiviso') === '1')
  const mezzoLista = (location.state as { mezzo?: string | null } | null)?.mezzo ?? null

  const catalogo = useCaricamento(() => getMateriali(db))
  const materiali = catalogo.stato === 'pronto' ? catalogo.dati : iniziale.materiali
  const [materialeId, setMaterialeId] = useState(iniziale.materialeId)
  const [quantita, setQuantita] = useState(locale?.quantita ?? condiviso?.quantita ?? 1)
  const [unita, setUnita] = useState(locale?.unita ?? condiviso?.unita ?? '')
  const [posizione, setPosizione] = useState(locale?.posizione ?? condiviso?.posizione ?? null)
  const [mezzo, setMezzo] = useState(inModifica ? (locale?.mezzo ?? condiviso?.mezzo ?? null) : mezzoLista)
  const [note, setNote] = useState(locale?.note ?? condiviso?.note ?? '')
  const [salvando, setSalvando] = useState(false)
  // Il mezzo già salvato resta scegliibile anche se tolto dal backend.
  const mezzi = [...new Set([...mezziInCache(), ...(mezzo ? [mezzo] : [])])].sort()

  async function salva() {
    if (!materialeId) return avvisa('Seleziona un materiale')
    setSalvando(true)
    try {
      if (!suServer) {
        await saveMaterialeUsato(db, {
          id: locale?.id ?? nuovoId(),
          materiale_id: materialeId,
          quantita,
          unita: unita.trim() || null,
          posizione,
          mezzo,
          note: note.trim() || null,
          created_at: locale?.created_at ?? null,
        })
        datiCambiati()
      } else {
        const nome = materiali.find((m) => m.id === materialeId)?.nome
        if (!nome) throw new ErroreBackend('materiale non trovato nel catalogo')
        if (!account.token) throw new NonAutorizzato('')
        const dati = datiMaterialeCondiviso({ materiale: nome, quantita, unita, posizione, mezzo, note })
        const backend = new Backend()
        if (condiviso) await backend.aggiornaMaterialeCondiviso(account.token, condiviso.id, dati)
        else await backend.creaMaterialeCondiviso(account.token, dati)
      }
      torna()
    } catch (e) {
      if (e instanceof NonAutorizzato) {
        // Sessione scaduta: si esce e si torna alla lista, che mostra l'accesso.
        logout()
        avvisa('Sessione scaduta: accedi di nuovo per condividere.')
        torna()
      } else if (e instanceof NonTrovato) {
        avvisa('Questo materiale è già stato ripristinato da qualcun altro.')
        torna()
      } else {
        setSalvando(false)
        avvisa(`Errore durante il salvataggio: ${suServer ? messaggioErroreBackend(e) : messaggio(e)}`)
      }
    }
  }

  const etichetta = (t: string) => (
    <Typography color="primary" sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>
      {t}
    </Typography>
  )
  return (
    <Pagina
      titolo={titolo}
      indietro="/tools/materiali-usati"
      azioni={
        salvando ? (
          <CircularProgress size={20} sx={{ mx: 1.5 }} />
        ) : (
          <Tooltip title="Salva">
            <IconButton onClick={() => void salva()}>
              <Check />
            </IconButton>
          </Tooltip>
        )
      }
    >
      <Box sx={{ py: 2, maxWidth: 640, display: 'grid', gap: 2.5 }}>
        {suServer && (
          <Box
            sx={{
              display: 'flex',
              gap: 1.25,
              alignItems: 'center',
              p: 1.5,
              borderRadius: '8px',
              bgcolor: alpha(COLORI.primario, 0.1),
              border: 1,
              borderColor: alpha(COLORI.primario, 0.3),
            }}
          >
            <GroupsOutlined color="primary" sx={{ fontSize: 20 }} />
            <Typography color="text.secondary" sx={{ fontSize: 13 }}>
              Condiviso con tutti: lo vedono gli altri volontari con accesso, e chiunque di loro può segnarlo come ripristinato.
            </Typography>
          </Box>
        )}
        <Box>
          {etichetta('Materiale *')}
          <SelettoreMateriale materiali={materiali} selezionato={materialeId} onChange={setMaterialeId} />
        </Box>
        <Box>
          {etichetta('Quantità')}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <IconButton disabled={quantita <= 1} onClick={() => setQuantita(quantita - 1)} aria-label="Meno uno">
              <RemoveCircleOutline />
            </IconButton>
            <Typography sx={{ width: 48, textAlign: 'center', fontSize: 20, fontWeight: 700 }}>{quantita}</Typography>
            <IconButton onClick={() => setQuantita(quantita + 1)} aria-label="Più uno">
              <AddCircleOutline />
            </IconButton>
            <TextField
              sx={{ ml: 1.5 }}
              placeholder="Unità (opzionale: flaconi, ml, confezioni...)"
              value={unita}
              onChange={(e) => setUnita(e.target.value)}
            />
          </Box>
        </Box>
        {/* Niente sezione senza mezzi: un'intestazione senza scelte confonde. */}
        {mezzi.length > 0 && (
          <Box>
            {etichetta('Mezzo')}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {mezzi.map((m) => (
                <Chip key={m} label={m} variant={mezzo === m ? 'filled' : 'outlined'} color={mezzo === m ? 'primary' : 'default'} onClick={() => setMezzo(mezzo === m ? null : m)} />
              ))}
            </Box>
          </Box>
        )}
        <Box>
          {etichetta('Posizione')}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {POSIZIONI_MATERIALE.map((p) => (
              <Chip
                key={p}
                label={p}
                variant={posizione === p ? 'filled' : 'outlined'}
                color={posizione === p ? 'primary' : 'default'}
                onClick={() => setPosizione(posizione === p ? null : p)}
              />
            ))}
          </Box>
        </Box>
        <Box>
          {etichetta('Note')}
          <TextField multiline minRows={3} placeholder="Note (opzionale)" value={note} onChange={(e) => setNote(e.target.value)} />
        </Box>
      </Box>
    </Pagina>
  )
}

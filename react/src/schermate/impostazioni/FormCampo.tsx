import Add from '@mui/icons-material/Add'
import Check from '@mui/icons-material/Check'
import Close from '@mui/icons-material/Close'
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState } from 'react'
import { useParams } from 'react-router'
import { PallinoColore } from '../../componenti/CampiServizio'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Pagina, useIndietro } from '../../componenti/Pagina'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import { coloreLibero, nomeTipoCampo, TIPI_CAMPO, TIPO, tipoConOpzioni, type CampoServizio } from '../../dati/campi'
import { useDati } from '../../dati/DatiContext'
import {
  contaValoriNonPiuValidi,
  nuovoId,
  saveCampoServizio
  } from '../../dati/helpers'
import { COLORI, PALETTE } from '../../tema'
import { IconaTipo } from './IconaTipo'

// Modulo di un campo dei servizi: nome, tipo, valori (con colori) e
// spiegazione di ogni tipo. Nuovo campo o modifica di uno esistente.

const SPIEGAZIONI: Record<string, string> = {
  [TIPO.sessoEta]: 'Campo speciale: sesso ed età sulla stessa riga del servizio. Non si elimina: se non serve, nascondilo.',
  [TIPO.tendina]: 'Si sceglie un valore da un menu a tendina.',
  [TIPO.colori]: "Si sceglie un valore tra quelli dell'elenco, ognuno col suo colore.",
  [TIPO.numero]: "Si scrive un numero, per esempio un'età.",
  [TIPO.orario]: "Si sceglie un'ora con l'orologio, per esempio 14:30.",
  [TIPO.combo]: "Si possono scegliere più valori dell'elenco insieme.",
  [TIPO.comboRicerca]: 'Come la combo box, ma i valori si cercano scrivendo: comoda con elenchi lunghi.',
  [TIPO.tabellaOrari]:
    "Una tabella con una riga per voce (es. Chiamata, Arrivo sul posto, Partenza) e accanto l'ora, scelta con l'orologio.",
}

/** Un valore dell'elenco mentre lo si modifica: l'id resta quello salvato, i servizi puntano a quello. */
interface OpzioneInModifica {
  id: string
  nome: string
  colore: string | null
}

/** Pagina di creazione o modifica di un campo (/impostazioni/campi/nuovo o /:id). */
export function FormCampo() {
  const { id } = useParams()
  const anag = useAnagrafiche()
  // Prima che le anagrafiche siano caricate non si sa ancora se il campo esiste.
  if (!anag.caricato) return <Pagina titolo={id === undefined ? 'Nuovo campo' : 'Modifica campo'} indietro="/impostazioni/campi"><Caricamento /></Pagina>
  const campo = id === undefined ? null : (anag.campiServizio.find((c) => c.id === id) ?? null)
  if (id !== undefined && !campo) {
    return (
      <Pagina titolo="Modifica campo" indietro="/impostazioni/campi">
        <Typography color="text.secondary" sx={{ p: 2 }}>
          Campo non trovato.
        </Typography>
      </Pagina>
    )
  }
  return <ModuloCampo key={id ?? 'nuovo'} campo={campo} />
}

function ModuloCampo({ campo }: { campo: CampoServizio | null }) {
  const anag = useAnagrafiche()
  const { datiCambiati } = useDati()
  const { conferma, avvisa } = useDialoghi()
  const torna = useIndietro('/impostazioni/campi')
  const [nome, setNome] = useState(campo?.nome ?? '')
  const [tipo, setTipo] = useState(campo?.tipo ?? TIPO.tendina)
  const [visibile, setVisibile] = useState(campo?.visibile ?? true)
  // I valori restano anche passando a testo o numero: tornando a tendina o
  // colori prima di salvare si ritrovano. Si salvano solo per i tipi che li usano.
  const [opzioni, setOpzioni] = useState<OpzioneInModifica[]>(() =>
    campo && campo.opzioni.length
      ? campo.opzioni.map((o) => ({ id: o.id, nome: o.nome, colore: o.colore ?? null }))
      : [{ id: nuovoId(), nome: '', colore: tipo === TIPO.colori ? PALETTE[0] : null }],
  )
  const [salvando, setSalvando] = useState(false)
  const [sceltaColore, setSceltaColore] = useState<string | null>(null)
  // Lo speciale ha nome e tipo fissi: se ne cambiano solo visibilità e valori del sesso.
  const speciale = tipo === TIPO.sessoEta
  const conOpzioni = tipoConOpzioni(tipo)

  const cambiaOpzione = (oid: string, modifica: Partial<OpzioneInModifica>) =>
    setOpzioni((l) => l.map((o) => (o.id === oid ? { ...o, ...modifica } : o)))

  /** Passando a "Colori" i valori senza colore ne ricevono uno: tendina e colori hanno gli stessi id. */
  function cambiaTipo(t: string) {
    setTipo(t)
    if (t === TIPO.colori) {
      setOpzioni((l) => {
        const nuova: OpzioneInModifica[] = []
        for (const o of l) nuova.push(o.colore ? o : { ...o, colore: coloreLibero([...nuova, ...l].map((x) => x.colore), PALETTE) })
        return nuova
      })
    }
  }

  async function salva() {
    // Già in corso (anche solo il conteggio qui sotto): un secondo tocco
    // aprirebbe una seconda conferma.
    if (salvando) return
    const nomeFinale = speciale && campo ? campo.nome : nome.trim()
    if (!nomeFinale) return avvisa('Scrivi il nome del campo')
    if (anag.campiServizio.some((c) => c.id !== campo?.id && c.nome.toLowerCase() === nomeFinale.toLowerCase())) {
      return avvisa(`Esiste già un campo «${nomeFinale}»`)
    }
    const valori: CampoServizio['opzioni'] = []
    if (conOpzioni) {
      const visti = new Set<string>()
      for (const o of opzioni) {
        const n = o.nome.trim()
        if (!n) continue // righe lasciate vuote: si ignorano
        if (visti.has(n.toLowerCase())) return avvisa(`Il valore «${n}» c'è due volte`)
        visti.add(n.toLowerCase())
        valori.push({ id: o.id, nome: n, colore: tipo === TIPO.colori ? (o.colore ?? PALETTE[0]) : null })
      }
      if (valori.length === 0) return avvisa(tipo === TIPO.tabellaOrari ? 'Aggiungi almeno una riga' : 'Aggiungi almeno un valore')
    }
    const nuovo: CampoServizio = { id: campo?.id ?? nuovoId(), nome: nomeFinale, tipo, opzioni: valori, visibile, ordine: campo?.ordine ?? 0 }

    setSalvando(true)
    // In modifica: se dei servizi perdono il valore lo si dice prima, con quanti sono.
    if (campo) {
      let n: number
      try {
        n = await contaValoriNonPiuValidi(db, nuovo)
      } catch (e) {
        setSalvando(false)
        return avvisa(`Errore: ${messaggio(e)}`)
      }
      if (n > 0) {
        const quanti = n === 1 ? 'un servizio' : `${n} servizi`
        const ok = await conferma({
          titolo: 'Togliere dei valori?',
          testo:
            campo.tipo !== nuovo.tipo
              ? `Cambiando il tipo, il valore di «${nomeFinale}» viene tolto da ${quanti}.`
              : `Hai tolto dall'elenco un valore usato da ${quanti}: verrà tolto anche da lì.`,
          conferma: 'Salva',
          pericolo: true,
        })
        if (!ok) return setSalvando(false)
      }
    }
    try {
      await saveCampoServizio(db, nuovo)
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  const etichetta = (t: string) => (
    <Typography color="primary" sx={{ fontWeight: 600, fontSize: 13, mb: 1 }}>
      {t}
    </Typography>
  )
  return (
    <Pagina
      titolo={campo ? 'Modifica campo' : 'Nuovo campo'}
      indietro="/impostazioni/campi"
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
      <Box sx={{ py: 2, maxWidth: 640 }}>
        {etichetta('Nome')}
        {speciale && campo ? (
          <Typography sx={{ fontSize: 16 }}>{campo.nome}</Typography>
        ) : (
          <TextField
            placeholder="es. Patologie"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            slotProps={{ htmlInput: { autoCapitalize: 'sentences', 'aria-label': 'Nome del campo' } }}
          />
        )}
        <Box sx={{ height: 20 }} />
        {etichetta('Tipo')}
        {speciale ? (
          <Typography sx={{ fontSize: 16 }}>{nomeTipoCampo(tipo)}</Typography>
        ) : (
          // Chip che vanno a capo: con otto tipi dei segmenti non ci starebbero in un telefono.
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {TIPI_CAMPO.map((t) => (
              <Chip
                key={t}
                label={nomeTipoCampo(t)}
                icon={<Box sx={{ display: 'flex', '& svg': { fontSize: 18 } }}><IconaTipo tipo={t} /></Box>}
                variant={tipo === t ? 'filled' : 'outlined'}
                aria-pressed={tipo === t}
                onClick={() => cambiaTipo(t)}
                sx={tipo === t ? { bgcolor: alpha(COLORI.primario, 0.25) } : undefined}
              />
            ))}
          </Box>
        )}
        <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.75 }}>
          {SPIEGAZIONI[tipo] ?? 'Si scrive un testo libero.'}
        </Typography>
        {/* Tutta la riga è l'etichetta dell'interruttore: niente controllo dentro un pulsante. */}
        <Box component="label" sx={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 1.5, py: 1.5, cursor: 'pointer' }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography>Mostra nel servizio</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              Se lo nascondi non compare nel modulo e nel dettaglio, ma i valori già salvati restano.
            </Typography>
          </Box>
          <Switch checked={visibile} onChange={(e) => setVisibile(e.target.checked)} />
        </Box>
        {conOpzioni && (
          <Box sx={{ mt: 1.5 }}>
            {etichetta(speciale ? 'Valori del sesso' : tipo === TIPO.tabellaOrari ? 'Righe della tabella' : 'Valori')}
            {opzioni.map((o, i) => (
              <Box key={o.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                {tipo === TIPO.colori && (
                  <IconButton size="small" onClick={() => setSceltaColore(o.id)} aria-label="Colore">
                    <PallinoColore colore={o.colore} dimensione={28} />
                  </IconButton>
                )}
                <TextField
                  placeholder={tipo === TIPO.tabellaOrari ? `Riga ${i + 1}` : `Valore ${i + 1}`}
                  value={o.nome}
                  onChange={(e) => cambiaOpzione(o.id, { nome: e.target.value })}
                  slotProps={{ htmlInput: { autoCapitalize: 'sentences', 'aria-label': tipo === TIPO.tabellaOrari ? `Riga ${i + 1}` : `Valore ${i + 1}` } }}
                />
                <Tooltip title="Togli valore">
                  <span>
                    <IconButton
                      disabled={opzioni.length <= 1}
                      onClick={() => setOpzioni((l) => l.filter((x) => x.id !== o.id))}
                      sx={{ color: 'text.secondary' }}
                      aria-label="Togli valore"
                    >
                      <Close />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            ))}
            <Button
              startIcon={<Add />}
              onClick={() =>
                setOpzioni((l) => [...l, { id: nuovoId(), nome: '', colore: tipo === TIPO.colori ? coloreLibero(l.map((x) => x.colore), PALETTE) : null }])
              }
            >
              {tipo === TIPO.tabellaOrari ? 'Aggiungi riga' : 'Aggiungi valore'}
            </Button>
          </Box>
        )}
      </Box>
      <Dialog open={sceltaColore !== null} onClose={() => setSceltaColore(null)}>
        <DialogTitle>Colore</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, maxWidth: 300 }}>
          {PALETTE.map((hex) => {
            const sel = opzioni.find((o) => o.id === sceltaColore)?.colore === hex
            return (
              <ButtonBase
                key={hex}
                aria-label={`Colore ${hex}`}
                aria-pressed={sel}
                onClick={() => {
                  if (sceltaColore) cambiaOpzione(sceltaColore, { colore: hex })
                  setSceltaColore(null)
                }}
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  bgcolor: hex,
                  border: sel ? 3 : 0,
                  borderColor: 'text.primary',
                  color: 'text.primary',
                }}
              >
                {sel && <Check sx={{ fontSize: 18 }} />}
              </ButtonBase>
            )
          })}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSceltaColore(null)}>Annulla</Button>
        </DialogActions>
      </Dialog>
    </Pagina>
  )
}

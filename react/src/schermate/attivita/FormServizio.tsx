import Check from '@mui/icons-material/Check'
import Close from '@mui/icons-material/Close'
import { Box, Chip, CircularProgress, Divider, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { Fragment, useState } from 'react'
import { useParams } from 'react-router'
import { PallinoColore, SceltaConRicerca } from '../../componenti/CampiServizio'
import { messaggio, useDialoghi } from '../../componenti/Dialoghi'
import { Caricamento, Errore, Pagina, TitoloSezione, useIndietro } from '../../componenti/Pagina'
import { SelettoreOspedale } from '../../componenti/Selettori'
import { db } from '../../db/client'
import { useAnagrafiche } from '../../dati/Anagrafiche'
import {
  campoSpeciale,
  etaDi,
  formatNumeroCampo,
  parseNumeroCampo,
  pulisci,
  sessoDi,
  TIPO,
  valoreValido,
  type CampoServizio,
} from '../../dati/campi'
import { useCaricamento, useDati } from '../../dati/DatiContext'
import { getServizi, nuovoId, saveServizio } from '../../dati/helpers'
import { CODICI_CHIAMATA, CODICI_USCITA, type Servizio } from '../../dati/modelli'
import { coloreCodice, coloreDaHex, COLORI } from '../../tema'

// Modulo di un servizio (servizio_form.dart). Ordine voluto dall'utente:
// codici, ospedale, descrizione, poi i campi personalizzati visibili.

export default function FormServizio() {
  const { id: turnoId = '', servizioId } = useParams()
  const [idNuovo] = useState(nuovoId)
  const caricamento = useCaricamento(async (): Promise<Servizio | null> => {
    if (!servizioId) {
      return {
        id: idNuovo,
        turno_id: turnoId,
        codice_chiamata: null,
        codice_uscita: null,
        ospedale_id: null,
        descrizione: null,
        // L'ordine vero lo calcola saveServizio (in fondo all'elenco).
        ordine: 0,
        campi: {},
      }
    }
    return (await getServizi(db, turnoId)).find((s) => s.id === servizioId) ?? null
  }, [turnoId, servizioId])
  const titolo = servizioId ? 'Modifica servizio' : 'Nuovo servizio'
  if (caricamento.stato === 'pronto' && caricamento.dati) {
    return <Modulo key={caricamento.dati.id} titolo={titolo} iniziale={caricamento.dati} />
  }
  return (
    <Pagina titolo={titolo} indietro={`/turni/${turnoId}`}>
      {caricamento.stato === 'caricamento' ? (
        <Caricamento />
      ) : (
        <Errore errore={caricamento.stato === 'errore' ? caricamento.errore : 'Servizio non trovato'} />
      )}
    </Pagina>
  )
}

/** Testo che il modulo mostra per un valore salvato di un campo testo o numero. */
const testoDi = (v: unknown) => (typeof v === 'number' ? formatNumeroCampo(v) : typeof v === 'string' ? v : '')

function Modulo({ titolo, iniziale }: { titolo: string; iniziale: Servizio }) {
  const anag = useAnagrafiche()
  const { avvisa } = useDialoghi()
  const { datiCambiati } = useDati()
  const torna = useIndietro(`/turni/${iniziale.turno_id}`)
  const [s, setS] = useState(iniziale)
  // Valori dei campi personalizzati partendo da quelli salvati: comprende i
  // campi nascosti, che il modulo non mostra ma non deve cancellare.
  const [campi, setCampi] = useState<Record<string, unknown>>(iniziale.campi)
  // Testo dei campi testo e numero (e dell'età) mentre si scrive, letto
  // solo al salvataggio. Finché un campo non è stato toccato vale il valore
  // salvato: così non dipende dall'ordine in cui arrivano le anagrafiche.
  const [testi, setTesti] = useState<Record<string, string>>({})
  const testo = (campo: CampoServizio) => testi[campo.id] ?? testoDi(campi[campo.id])
  const testoEta = (campo: CampoServizio) => {
    const t = testi[`${campo.id}.eta`]
    if (t !== undefined) return t
    const eta = etaDi(campo, campi[campo.id])
    return eta === null ? '' : formatNumeroCampo(eta)
  }
  const scrivi = (chiave: string, v: string) => setTesti((t) => ({ ...t, [chiave]: v }))
  const [salvando, setSalvando] = useState(false)

  const imposta = (id: string, valore: unknown) =>
    setCampi((c) => {
      const nuovi = { ...c }
      if (valore === null || valore === undefined || (Array.isArray(valore) && valore.length === 0)) delete nuovi[id]
      else if (typeof valore === 'object' && !Array.isArray(valore) && Object.keys(valore).length === 0) delete nuovi[id]
      else nuovi[id] = valore
      return nuovi
    })

  /**
   * Valori da salvare: quelli di prima con sopra i campi visibili come sono
   * adesso. null, dopo l'avviso, se un numero non è un numero.
   */
  function valoriCampi(): Record<string, unknown> | null {
    const valori = { ...campi }
    for (const campo of anag.campiVisibili) {
      if (campoSpeciale(campo)) {
        const parti: Record<string, unknown> = { ...((campi[campo.id] as Record<string, unknown> | undefined) ?? {}) }
        delete parti.eta
        const eta = testoEta(campo).trim()
        if (eta) {
          const n = parseNumeroCampo(eta)
          if (n === null) {
            avvisa("L'età deve essere un numero")
            return null
          }
          parti.eta = n
        }
        if (Object.keys(parti).length === 0) delete valori[campo.id]
        else valori[campo.id] = parti
        continue
      }
      if (campo.tipo !== TIPO.testo && campo.tipo !== TIPO.numero) continue
      const t = testo(campo).trim()
      if (!t) delete valori[campo.id]
      else if (campo.tipo === TIPO.testo) valori[campo.id] = t
      else {
        const n = parseNumeroCampo(t)
        if (n === null) {
          avvisa(`«${campo.nome}» deve essere un numero`)
          return null
        }
        valori[campo.id] = n
      }
    }
    return valori
  }

  async function salva() {
    const valori = valoriCampi()
    if (!valori) return
    setSalvando(true)
    try {
      await saveServizio(db, { ...s, descrizione: s.descrizione?.trim() || null, campi: valori })
      datiCambiati()
      torna()
    } catch (e) {
      setSalvando(false)
      avvisa(`Errore durante il salvataggio: ${messaggio(e)}`)
    }
  }

  function chipCodici(codici: readonly string[], scelto: string | null, onScegli: (c: string | null) => void) {
    return (
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {codici.map((c) => {
          const colore = coloreCodice(c)
          const sel = scelto === c
          return (
            <Chip
              aria-pressed={sel}
              key={c}
              label={c}
              variant={sel ? 'filled' : 'outlined'}
              onClick={() => onScegli(sel ? null : c)}
              sx={{ color: sel ? colore : 'text.secondary', bgcolor: sel ? alpha(colore, 0.3) : undefined, fontWeight: sel ? 600 : 400 }}
            />
          )
        })}
      </Box>
    )
  }

  function inputCampo(campo: CampoServizio) {
    const valore = campi[campo.id]
    switch (campo.tipo) {
      case TIPO.tendina:
        return (
          <TextField
            select
            value={valoreValido(campo, valore) ? (valore as string) : ''}
            onChange={(e) => imposta(campo.id, e.target.value || null)}
            slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': campo.nome } }}
          >
            <MenuItem value="">—</MenuItem>
            {campo.opzioni.map((o) => (
              <MenuItem key={o.id} value={o.id}>
                {o.nome}
              </MenuItem>
            ))}
          </TextField>
        )
      case TIPO.colori: {
        // Come i codici: toccare quello scelto lo toglie.
        const scelto = valoreValido(campo, valore) ? (valore as string) : null
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {campo.opzioni.map((o) => {
              const sel = scelto === o.id
              const colore = coloreDaHex(o.colore) ?? '#888888'
              return (
                <Chip
                  aria-pressed={sel}
                  key={o.id}
                  avatar={<PallinoColore colore={o.colore} />}
                  label={o.nome}
                  variant="outlined"
                  onClick={() => imposta(campo.id, sel ? null : o.id)}
                  sx={{
                    pl: 0.75,
                    bgcolor: sel ? alpha(colore, 0.3) : undefined,
                    borderColor: sel ? colore : undefined,
                    borderWidth: sel ? 1.5 : 1,
                  }}
                />
              )
            })}
          </Box>
        )
      }
      case TIPO.numero:
        return (
          <TextField
            placeholder="Numero"
            value={testo(campo)}
            onChange={(e) => scrivi(campo.id, e.target.value)}
            slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': campo.nome } }}
          />
        )
      case TIPO.orario: {
        const ora = (pulisci(campo, valore) as string | null) ?? ''
        return (
          <OraConX valore={ora} onChange={(v) => imposta(campo.id, v)} etichettaX="Togli l'orario" />
        )
      }
      case TIPO.tabellaOrari: {
        const orari = (pulisci(campo, valore) as Record<string, string> | null) ?? {}
        const impostaRiga = (rigaId: string, ora: string | null) => {
          const nuovi = { ...orari }
          if (ora) nuovi[rigaId] = ora
          else delete nuovi[rigaId]
          imposta(campo.id, nuovi)
        }
        return (
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
            {campo.opzioni.map((o, i) => (
              <Fragment key={o.id}>
                {i > 0 && <Divider />}
                <Box sx={{ display: 'flex', alignItems: 'center', pl: 1.5, gap: 1 }}>
                  <Typography sx={{ flexGrow: 1, fontSize: 14 }}>{o.nome}</Typography>
                  <OraConX valore={orari[o.id] ?? ''} onChange={(v) => impostaRiga(o.id, v)} etichettaX="Togli l'ora" compatta />
                </Box>
              </Fragment>
            ))}
          </Box>
        )
      }
      case TIPO.comboRicerca:
        return (
          <SceltaConRicerca
            campo={campo}
            scelti={(pulisci(campo, valore) as string[] | null) ?? []}
            onChange={(ids) => imposta(campo.id, ids)}
          />
        )
      case TIPO.combo: {
        // Gli id si salvano nell'ordine dell'elenco, non in quello del tocco.
        const scelti = (pulisci(campo, valore) as string[] | null) ?? []
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {campo.opzioni.map((o) => {
              const sel = scelti.includes(o.id)
              return (
                <Chip
                  aria-pressed={sel}
                  key={o.id}
                  label={o.nome}
                  icon={sel ? <Check /> : undefined}
                  variant={sel ? 'filled' : 'outlined'}
                  onClick={() =>
                    imposta(
                      campo.id,
                      campo.opzioni.filter((x) => (x.id === o.id ? !sel : scelti.includes(x.id))).map((x) => x.id),
                    )
                  }
                  sx={{ bgcolor: sel ? alpha(COLORI.primario, 0.25) : undefined }}
                />
              )
            })}
          </Box>
        )
      }
      default:
        return <TextField value={testo(campo)} onChange={(e) => scrivi(campo.id, e.target.value)} slotProps={{ htmlInput: { 'aria-label': campo.nome } }} />
    }
  }

  function inputSessoEta(campo: CampoServizio) {
    const sesso = sessoDi(campo, campi[campo.id])?.id ?? ''
    return (
      <Stack direction="row" spacing={1.5}>
        <Box sx={{ flex: 1 }}>
          <TitoloSezione>Sesso</TitoloSezione>
          <TextField
            select
            value={sesso}
            slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Sesso' } }}
            onChange={(e) => {
              const parti: Record<string, unknown> = { ...((campi[campo.id] as Record<string, unknown> | undefined) ?? {}) }
              if (e.target.value) parti.sesso = e.target.value
              else delete parti.sesso
              imposta(campo.id, parti)
            }}
          >
            <MenuItem value="">—</MenuItem>
            {campo.opzioni.map((o) => (
              <MenuItem key={o.id} value={o.id}>
                {o.nome}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        <Box sx={{ flex: 1 }}>
          <TitoloSezione>Età</TitoloSezione>
          <TextField
            placeholder="Anni"
            value={testoEta(campo)}
            onChange={(e) => scrivi(`${campo.id}.eta`, e.target.value)}
            slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': 'Età' } }}
          />
        </Box>
      </Stack>
    )
  }

  return (
    <Pagina
      titolo={titolo}
      indietro={`/turni/${iniziale.turno_id}`}
      modificato={
        !salvando &&
        (JSON.stringify(s) !== JSON.stringify(iniziale) || JSON.stringify(campi) !== JSON.stringify(iniziale.campi) || Object.keys(testi).length > 0)
      }
      azioni={
        salvando ? (
          <CircularProgress size={20} sx={{ m: 1.5 }} />
        ) : (
          <Tooltip title="Salva">
            <IconButton onClick={salva}>
              <Check />
            </IconButton>
          </Tooltip>
        )
      }
    >
      <Stack spacing={2.5} sx={{ pt: 1 }}>
        <Box>
          <TitoloSezione>Codice chiamata</TitoloSezione>
          {chipCodici(CODICI_CHIAMATA, s.codice_chiamata, (c) => setS({ ...s, codice_chiamata: c }))}
        </Box>
        <Box>
          <TitoloSezione>Codice uscita</TitoloSezione>
          {chipCodici(CODICI_USCITA, s.codice_uscita, (c) => setS({ ...s, codice_uscita: c }))}
        </Box>
        <Box>
          <TitoloSezione>Ospedale</TitoloSezione>
          <SelettoreOspedale ospedali={anag.ospedali} selezionato={s.ospedale_id} onChange={(id) => setS({ ...s, ospedale_id: id })} />
        </Box>
        <Box>
          <TitoloSezione>Descrizione</TitoloSezione>
          <TextField
            multiline
            minRows={4}
            maxRows={10}
            placeholder="Descrizione del servizio in markdown (opzionale)"
            slotProps={{ htmlInput: { 'aria-label': 'Descrizione' } }}
            value={s.descrizione ?? ''}
            onChange={(e) => setS({ ...s, descrizione: e.target.value })}
          />
        </Box>
        {anag.campiVisibili.map((campo) => (
          <Box key={campo.id}>
            {campoSpeciale(campo) ? (
              inputSessoEta(campo)
            ) : (
              <>
                <TitoloSezione>{campo.nome}</TitoloSezione>
                {inputCampo(campo)}
              </>
            )}
          </Box>
        ))}
      </Stack>
    </Pagina>
  )
}

/**
 * Ora del giorno col selettore del sistema (sul telefono l'orologio, in
 * formato 24 ore se il telefono lo usa) e la x per toglierla.
 */
function OraConX({
  valore,
  onChange,
  etichettaX,
  compatta,
}: {
  valore: string
  onChange: (v: string | null) => void
  etichettaX: string
  compatta?: boolean
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, width: compatta ? 'auto' : '100%' }}>
      <TextField
        type="time"
        value={valore}
        onChange={(e) => onChange(e.target.value || null)}
        size={compatta ? 'small' : undefined}
        variant={compatta ? 'standard' : 'outlined'}
        sx={{ width: compatta ? 110 : undefined, fontVariantNumeric: 'tabular-nums' }}
        slotProps={{ input: compatta ? { disableUnderline: true } : undefined, htmlInput: { 'aria-label': 'Orario' } }}
      />
      {valore && (
        <Tooltip title={etichettaX}>
          <IconButton size="small" onClick={() => onChange(null)}>
            <Close fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  )
}

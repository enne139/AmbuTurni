import EditCalendarOutlined from '@mui/icons-material/EditCalendarOutlined'
import Person from '@mui/icons-material/Person'
import WarningAmber from '@mui/icons-material/WarningAmber'
import {
  alpha,
  Box,
  ButtonBase,
  Divider,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useDialoghi } from '../../componenti/Dialoghi'
import { generaIcs, type EventoCalendario } from '../../piano/calendarioIcs'
import { assistenza, senzaTitolo, type PianoMensile } from '../../piano/pianoMensile'
import { salvaCalendario } from '../../piano/salvaCalendario'
import {
  apriFoglioSalvato,
  chiaveMeseOffset,
  etichettaMese,
  setGiorno,
  type StatoPiano,
} from '../../piano/statoPiano'
import { dataIso, formatData, GIORNI_SETTIMANA, MESI } from '../../utils/format'
import {
  COLORE_ALTRO,
  COLORE_ASSISTENZA,
  COLORE_NOME_CERCATO,
  COLORI_PAROLA,
  colorePerSlot,
  ETICHETTA_PAROLA,
  titoloEvento,
  ora,
  PAROLE,
  parola
  } from './aspetto'
import { DettaglioGiorno, Pallino } from './GiornoPiano'

// Calendario del mese del Piano turni: griglia dei giorni con i pallini
// dei turni, legenda e dettaglio del giorno scelto.

export function Calendario({ p, piano }: { p: StatoPiano; piano: PianoMensile }) {
  const { avvisa, conferma } = useDialoghi()
  const esclusi = new Set(p.ruoliEsclusi)
  const slotsGiorno = piano.delGiorno(p.giorno)
  const buchiGiorno = piano.buchiDelGiorno(p.giorno, esclusi)
  // giorniInServizio e non cercaNome: un titolare sostituito non lavora.
  const giorniConNome = piano.giorniInServizio(p.nomeCercato)
  const nome = p.nomeCercato.trim()
  // Turni grigi, senza mattina/pomeriggio/sera/notte nel foglio (assistenze e gettoni hanno già il loro colore).
  const giorniMese = Array.from({ length: piano.giorniNelMese }, (_, i) => piano.delGiorno(i + 1))
  const conTurniSenzaFascia = giorniMese.some((g) => g.some((s) => !assistenza(s) && parola(s) === null))
  // Blocchi con i nomi ma senza titolo nel foglio: qualcosa da sistemare nel foglio, da segnalare.
  const daSistemare = (giorno: number) => piano.delGiorno(giorno).some(senzaTitolo)
  const conDaSistemare = giorniMese.some((g) => g.some(senzaTitolo))

  /**
   * Tutti i turni del mese del nome cercato in un solo .ics, con la stessa
   * regola del segnalino. Prima un riepilogo: i turni senza orario nel
   * foglio non diventano eventi, e l'utente deve saperlo.
   */
  const aggiungiTutti = async () => {
    const eventi: EventoCalendario[] = []
    const visti = new Set<string>()
    let senzaOrario = 0
    let incompleti = 0
    for (const s of piano.slotInServizio(nome)) {
      // Blocco senza titolo: turno compilato a metà o annullato, nel
      // calendario sarebbe un "altro" senza senso. Si conta e si dice.
      if (senzaTitolo(s)) {
        incompleti++
        continue
      }
      const intervallo = piano.intervalloEvento(s)
      if (!intervallo) {
        senzaOrario++
        continue
      }
      const [inizio, fine] = intervallo
      const titolo = titoloEvento(s)
      // Stesso turno su più righe dello stesso blocco: un evento solo.
      const chiave = `${inizio.getTime()}|${fine.getTime()}|${titolo}`
      if (!visti.has(chiave)) {
        visti.add(chiave)
        eventi.push({ titolo, inizio, fine })
      }
    }
    if (eventi.length === 0) {
      avvisa(
        senzaOrario + incompleti > 0
          ? `I turni di ${nome} in questo mese non hanno un orario o un titolo nel foglio.`
          : `Nessun turno di ${nome} in questo mese.`,
      )
      return
    }
    const ok = await conferma({
      titolo: 'Aggiungi al calendario',
      conferma: 'Crea file',
      testo: (
        <>
          <Typography sx={{ mb: 1 }}>
            {eventi.length} turni di {nome} in {MESI[piano.mese - 1]} {piano.anno}:
          </Typography>
          {eventi.map((e) => (
            <Typography key={`${e.inizio.getTime()}${e.titolo}`} sx={{ fontSize: 13, py: 0.25 }}>
              {formatData(dataIso(e.inizio))} {ora(e.inizio)}-{ora(e.fine)} · {e.titolo}
            </Typography>
          ))}
          {senzaOrario > 0 && (
            <Typography color="text.secondary" sx={{ fontSize: 12, mt: 1 }}>
              {senzaOrario} turni esclusi: senza orario nel foglio.
            </Typography>
          )}
          {incompleti > 0 && (
            <Typography color="text.secondary" sx={{ fontSize: 12, mt: 1 }}>
              {incompleti} turni esclusi: blocco senza titolo nel foglio (da sistemare).
            </Typography>
          )}
        </>
      ),
    })
    if (!ok) return
    salvaCalendario(generaIcs(eventi), `cvs_turni_${piano.anno}_${String(piano.mese).padStart(2, '0')}.ics`)
  }

  // Settimana dal lunedì: celle vuote prima del giorno 1.
  const offset = (new Date(piano.anno, piano.mese - 1, 1).getDay() + 6) % 7
  const celle = Math.ceil((offset + piano.giorniNelMese) / 7) * 7
  // Una volta per apertura: new Date() durante il disegno non è "puro" per React.
  const [oggi] = useState(() => new Date())
  const meseCorrente = oggi.getFullYear() === piano.anno && oggi.getMonth() + 1 === piano.mese

  const pulsanteMese = (delta: number, etichetta: string, freccia: string) => {
    // Ogni mese ha un suo foglio: senza il link di quel mese non c'è niente da scaricare.
    const chiave = chiaveMeseOffset(piano, delta)
    const disponibile = chiave in p.fogli
    return (
      <Tooltip title={disponibile ? `${etichetta} (${etichettaMese(chiave)})` : `${etichetta}: nessun foglio salvato`}>
        <span>
          <IconButton size="small" disabled={!disponibile} onClick={() => void apriFoglioSalvato(chiave)} aria-label={etichetta}>
            <Typography sx={{ fontSize: 22, lineHeight: 1, width: 24 }}>{freccia}</Typography>
          </IconButton>
        </span>
      </Tooltip>
    )
  }

  return (
    <Box sx={{ py: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        {pulsanteMese(-1, 'Mese precedente', '‹')}
        <Box sx={{ flexGrow: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 0.75 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 16 }}>
            {MESI[piano.mese - 1]} {piano.anno}
          </Typography>
          {/* Aggiornamento in sottofondo fallito: si vede la copia in cache. */}
          {p.errore && (
            <Tooltip title={p.errore}>
              <WarningAmber color="primary" sx={{ fontSize: 16 }} />
            </Tooltip>
          )}
        </Box>
        {pulsanteMese(1, 'Mese successivo', '›')}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.25, rowGap: 0.25, alignItems: 'center', px: 1, py: 0.25 }}>
        {PAROLE.map((p) => (
          <VoceLegenda key={p} colore={COLORI_PAROLA[p]} testo={ETICHETTA_PAROLA[p]} />
        ))}
        {/* Il grigio solo nei mesi con turni senza fascia nel foglio: negli altri non corrisponderebbe a nulla. */}
        {conTurniSenzaFascia && <VoceLegenda colore={COLORE_ALTRO} testo="Altro" />}
        <VoceLegenda colore={COLORE_ASSISTENZA} testo="Assist./Gettone" />
        {conDaSistemare && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: 'primary.main' }}>
            <WarningAmber sx={{ fontSize: 11 }} />
            <Typography sx={{ fontSize: 10 }}>Da sistemare</Typography>
          </Box>
        )}
        {/* Di chi sono i segnalini persona, che possono restare da una sessione passata. */}
        {nome && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: COLORE_NOME_CERCATO }}>
              <Person sx={{ fontSize: 11 }} />
              <Typography sx={{ fontSize: 10 }}>{nome}</Typography>
            </Box>
            <Tooltip title="Aggiungi i miei turni al calendario">
              <IconButton size="small" onClick={() => void aggiungiTutti()} sx={{ p: 0.25, color: COLORE_NOME_CERCATO }}>
                <EditCalendarOutlined sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          </>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', px: 0.5, mt: 0.5 }}>
        {GIORNI_SETTIMANA.map((g) => (
          <Typography key={g} color="text.disabled" sx={{ textAlign: 'center', fontSize: 11, fontWeight: 600, py: 0.5 }}>
            {g}
          </Typography>
        ))}
        {Array.from({ length: celle }, (_, i) => {
          const giorno = i - offset + 1
          if (giorno < 1 || giorno > piano.giorniNelMese) return <Box key={i} sx={{ height: 44 }} />
          const senzaDati = piano.delGiorno(giorno).length === 0
          const buchi = piano.buchiDelGiorno(giorno, esclusi)
          const scelto = giorno === p.giorno
          const isOggi = meseCorrente && oggi.getDate() === giorno
          return (
            <ButtonBase
              key={i}
              onClick={() => setGiorno(giorno)}
              sx={(t) => ({
                height: 44,
                m: '1px',
                borderRadius: '8px',
                position: 'relative',
                flexDirection: 'column',
                bgcolor: scelto ? alpha(t.palette.primary.main, 0.18) : undefined,
                border: 1,
                borderColor: scelto ? 'primary.main' : isOggi ? alpha(t.palette.text.primary, 0.24) : 'transparent',
              })}
            >
              <Typography
                sx={{
                  fontSize: 13,
                  lineHeight: 1.3,
                  fontWeight: scelto || isOggi ? 700 : 400,
                  // Giorno senza scheda nel foglio: attenuato, non sembra un giorno senza buchi.
                  color: senzaDati ? 'text.disabled' : isOggi ? 'primary.main' : 'text.primary',
                }}
              >
                {giorno}
              </Typography>
              <Box sx={{ height: 8, display: 'flex', gap: '2px', alignItems: 'center' }}>
                {buchi.slice(0, 4).map((b, j) => (
                  <Pallino key={j} colore={colorePerSlot(b)} dimensione={5} />
                ))}
              </Box>
              {/* Nell'angolo e non fra i pallini, che dicono un'altra cosa (ruoli scoperti). */}
              {giorniConNome.has(giorno) && <Person sx={{ position: 'absolute', top: 2, right: 3, fontSize: 10, color: COLORE_NOME_CERCATO }} />}
              {/* Nell'altro angolo: un blocco senza titolo nel foglio, da sistemare. */}
              {daSistemare(giorno) && <WarningAmber sx={{ position: 'absolute', top: 2, left: 3, fontSize: 10, color: 'primary.main' }} />}
            </ButtonBase>
          )
        })}
      </Box>

      <Divider sx={{ mt: 0.5 }} />
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, px: 0.5, pt: 1.25, pb: 0.5 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
          {p.giorno} {MESI[piano.mese - 1]}
        </Typography>
        <Typography color={buchiGiorno.length ? 'primary' : 'text.secondary'} sx={{ fontSize: 13, fontWeight: buchiGiorno.length ? 600 : 400 }}>
          {buchiGiorno.length === 0 ? 'nessun buco' : buchiGiorno.length === 1 ? '1 buco' : `${buchiGiorno.length} buchi`}
        </Typography>
        {daSistemare(p.giorno) && (
          <Typography color="primary" sx={{ fontSize: 13, fontWeight: 600 }}>
            · da sistemare
          </Typography>
        )}
      </Box>
      {slotsGiorno.length === 0 ? (
        <Typography color="text.disabled" sx={{ textAlign: 'center', fontSize: 13, py: 4 }}>
          Nessun dato per questo giorno
        </Typography>
      ) : (
        <DettaglioGiorno piano={piano} slots={slotsGiorno} esclusi={esclusi} nomeCercato={nome} />
      )}
    </Box>
  )
}

function VoceLegenda({ colore, testo }: { colore: string; testo: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
      <Pallino colore={colore} />
      <Typography color="text.secondary" sx={{ fontSize: 10 }}>
        {testo}
      </Typography>
    </Box>
  )
}

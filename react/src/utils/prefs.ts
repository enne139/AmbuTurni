// Preferenze dell'app, in localStorage. Stesse chiavi e stesso formato di
// shared_preferences della versione Flutter sul web: prefisso "flutter." e
// valore in JSON. Le due versioni stanno sullo stesso indirizzo (React alla
// radice, Flutter per un po' su /v1/; fino alla 1.27.0 React era sotto /v2/),
// quindi React trova già le preferenze impostate nella versione Flutter.

export const PREF = {
  pianoTurniUrl: 'piano_turni_url',
  pianoTurniFogli: 'piano_turni_fogli',
  pianoTurniUltimaRicerca: 'piano_turni_ultima_ricerca',
  pianoTurniRuoliEsclusi: 'piano_turni_ruoli_esclusi',
  pianoTurniUltimoMese: 'piano_turni_ultimo_mese',
  pianoTurniFogliRimossi: 'piano_turni_fogli_rimossi',
  backendUrl: 'backend_url',
  syncFogliAttivo: 'backend_sync_fogli_attivo',
  paginaPrincipale: 'pagina_principale',
  attivitaStatisticheAttive: 'attivita_statistiche_attive',
  pianoTurniInNavbar: 'piano_turni_in_navbar',
  toolsAttivi: 'tools_attivi',
  toolsConosciuti: 'tools_conosciuti',
  modalitaChiara: 'modalita_chiara',
  accountToken: 'account_token',
  accountUsername: 'account_username',
  accountDeveCambiarePassword: 'account_deve_cambiare_password',
  tutorialCompletato: 'tutorial_completato',
  materialiMezzo: 'materiali_mezzo',
  materialiCondivisi: 'materiali_condivisi',
  mezziCache: 'mezzi_cache',
  turniVistaCalendario: 'turni_vista_calendario',
  assistenzeVistaCalendario: 'assistenze_vista_calendario',
  listaOspedaliVistaMappa: 'lista_ospedali_vista_mappa',
  // Solo React: codice a barre della tessera ruotato in orizzontale (MostraTessera).
  tessereOrizzontale: 'tessere_orizzontale',
} as const

export const BACKEND_URL_DEFAULT = 'https://ambuturni.maratuck.com/'

const PREFISSO = 'flutter.'

/** Valore salvato, oppure null se manca o non è JSON valido. */
export function leggiPref(chiave: string): unknown {
  try {
    // Anche getItem può lanciare: storage bloccato dalle impostazioni del
    // browser (SecurityError). L'app allora parte con i default.
    const grezzo = localStorage.getItem(PREFISSO + chiave)
    if (grezzo === null) return null
    return JSON.parse(grezzo) as unknown
  } catch {
    return null
  }
}

export function leggiStringa(chiave: string): string | null {
  const v = leggiPref(chiave)
  return typeof v === 'string' ? v : null
}

export function leggiBool(chiave: string): boolean | null {
  const v = leggiPref(chiave)
  return typeof v === 'boolean' ? v : null
}

export function leggiListaStringhe(chiave: string): string[] | null {
  const v = leggiPref(chiave)
  return Array.isArray(v) && v.every((e) => typeof e === 'string') ? (v as string[]) : null
}

/**
 * Salva un valore; null cancella la preferenza (torna al default).
 * Restituisce false se il browser non l'ha salvato: memoria piena
 * (QuotaExceededError) o storage bloccato. Non lancia mai: alcune scritture
 * avvengono all'avvio, e un errore lì lasciava la pagina bianca.
 */
export function scriviPref(chiave: string, valore: unknown): boolean {
  try {
    if (valore === null || valore === undefined) localStorage.removeItem(PREFISSO + chiave)
    else localStorage.setItem(PREFISSO + chiave, JSON.stringify(valore))
    return true
  } catch (e) {
    console.warn(`[preferenze] ${chiave} non salvata:`, e)
    return false
  }
}

/** Chiavi delle preferenze che iniziano con [prefisso] (senza "flutter."). Vuoto se lo storage è bloccato. */
export function chiaviPref(prefisso: string): string[] {
  try {
    const chiavi: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(PREFISSO + prefisso)) chiavi.push(k.slice(PREFISSO.length))
    }
    return chiavi
  } catch {
    return []
  }
}

/** Indirizzo del backend condiviso, con la barra finale. */
export function backendUrl(): string {
  const url = leggiStringa(PREF.backendUrl)?.trim() || BACKEND_URL_DEFAULT
  return url.endsWith('/') ? url : `${url}/`
}

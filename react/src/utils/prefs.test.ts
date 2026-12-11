import { afterEach, describe, expect, it, vi } from 'vitest'
import { storageFinto } from '../test/storageFinto'
import { backendUrl, chiaviPref, leggiBool, leggiListaStringhe, leggiStringa, PREF, scriviPref } from './prefs'

afterEach(() => vi.unstubAllGlobals())

describe('preferenze', () => {
  it('stesso formato di shared_preferences di Flutter: prefisso e JSON', () => {
    const dati = storageFinto({ 'flutter.piano_turni_url': '"https://docs.google.com/x"', 'flutter.backend_sync_fogli_attivo': 'false' })
    expect(leggiStringa(PREF.pianoTurniUrl)).toBe('https://docs.google.com/x')
    expect(leggiBool(PREF.syncFogliAttivo)).toBe(false)
    expect(scriviPref(PREF.pianoTurniRuoliEsclusi, ['quarto'])).toBe(true)
    expect(dati.get('flutter.piano_turni_ruoli_esclusi')).toBe('["quarto"]')
    expect(leggiListaStringhe(PREF.pianoTurniRuoliEsclusi)).toEqual(['quarto'])
    scriviPref(PREF.pianoTurniUrl, null)
    expect(dati.has('flutter.piano_turni_url')).toBe(false)
  })
  it('tipo sbagliato o JSON rovinato valgono come assenti', () => {
    storageFinto({ 'flutter.backend_sync_fogli_attivo': '"sì"', 'flutter.piano_turni_url': '{rotto' })
    expect(leggiBool(PREF.syncFogliAttivo)).toBeNull()
    expect(leggiStringa(PREF.pianoTurniUrl)).toBeNull()
  })
  it('memoria piena o storage bloccato: niente eccezioni', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new DOMException('bloccato', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('pieno', 'QuotaExceededError')
      },
      get length(): number {
        throw new DOMException('bloccato', 'SecurityError')
      },
    })
    expect(leggiStringa(PREF.pianoTurniUrl)).toBeNull()
    expect(scriviPref(PREF.pianoTurniUrl, 'x')).toBe(false)
    expect(chiaviPref('piano_turni_cache_')).toEqual([])
  })
  it('chiavi per prefisso e indirizzo del backend con la barra finale', () => {
    storageFinto({ 'flutter.piano_turni_cache_2026-01': '1', 'flutter.piano_turni_cache_2026-02': '1', 'altro.piano_turni_cache_x': '1' })
    expect(chiaviPref('piano_turni_cache_').sort()).toEqual(['piano_turni_cache_2026-01', 'piano_turni_cache_2026-02'])
    expect(backendUrl()).toBe('https://ambuturni.maratuck.com/')
    scriviPref(PREF.backendUrl, 'http://localhost:3000')
    expect(backendUrl()).toBe('http://localhost:3000/')
  })
})

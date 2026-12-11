// Schema SQL locale, copiato dalla versione Flutter (lib/db/database.dart) alla
// versione DB 20. Deve restare identico: i backup JSON passano da un'app
// all'altra riga per riga, e l'APK React dovrà aprire il database lasciato
// sul telefono dall'app Flutter.
export const SCHEMA_V20 = `
CREATE TABLE IF NOT EXISTS associazioni (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  colore TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS persone (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  cognome TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ospedali (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  citta TEXT,
  via TEXT,
  lat REAL,
  lng REAL,
  regione TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tipologie_turno (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  ordine INTEGER DEFAULT 0,
  colore TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tipologie_assistenza (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  ordine INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS turni (
  id TEXT PRIMARY KEY,
  associazione_id TEXT REFERENCES associazioni(id),
  numero_progressivo INTEGER,
  data TEXT NOT NULL,
  ore REAL,
  tipologie TEXT DEFAULT '[]',
  num_servizi INTEGER DEFAULT 0,
  orario TEXT,
  note TEXT,
  eq1_autista_id TEXT REFERENCES persone(id),
  eq1_cs_id TEXT REFERENCES persone(id),
  eq1_terzo_id TEXT REFERENCES persone(id),
  eq1_quarto_id TEXT REFERENCES persone(id),
  eq1_centralinista_id TEXT REFERENCES persone(id),
  eq2_autista_id TEXT REFERENCES persone(id),
  eq2_cs_id TEXT REFERENCES persone(id),
  eq2_terzo_id TEXT REFERENCES persone(id),
  eq2_quarto_id TEXT REFERENCES persone(id),
  eq2_centralinista_id TEXT REFERENCES persone(id),
  cambio_meta INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS servizi (
  id TEXT PRIMARY KEY,
  turno_id TEXT NOT NULL REFERENCES turni(id) ON DELETE CASCADE,
  codice_chiamata TEXT CHECK (codice_chiamata IN ('VERDE','GIALLO','ROSSO','DIMISSIONE')),
  codice_uscita   TEXT CHECK (codice_uscita IN ('VERDE','GIALLO','ROSSO','NERO','VUOTO','RIFIUTO')),
  ospedale_id TEXT REFERENCES ospedali(id),
  descrizione TEXT,
  ordine INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0,
  campi TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS assistenze (
  id TEXT PRIMARY KEY,
  associazione_id TEXT REFERENCES associazioni(id),
  numero_progressivo INTEGER,
  data TEXT NOT NULL,
  ore REAL,
  orario TEXT,
  note TEXT,
  eq1_autista_id TEXT REFERENCES persone(id),
  eq1_cs_id TEXT REFERENCES persone(id),
  eq1_terzo_id TEXT REFERENCES persone(id),
  eq1_quarto_id TEXT REFERENCES persone(id),
  eq1_centralinista_id TEXT REFERENCES persone(id),
  eq2_autista_id TEXT REFERENCES persone(id),
  eq2_cs_id TEXT REFERENCES persone(id),
  eq2_terzo_id TEXT REFERENCES persone(id),
  eq2_quarto_id TEXT REFERENCES persone(id),
  eq2_centralinista_id TEXT REFERENCES persone(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_servizi_turno ON servizi(turno_id);
CREATE INDEX IF NOT EXISTS idx_servizi_ospedale ON servizi(ospedale_id);
CREATE INDEX IF NOT EXISTS idx_turni_assoc ON turni(associazione_id);
CREATE INDEX IF NOT EXISTS idx_assistenze_assoc ON assistenze(associazione_id);

CREATE TABLE IF NOT EXISTS materiali (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS materiali_usati (
  id TEXT PRIMARY KEY,
  materiale_id TEXT NOT NULL REFERENCES materiali(id) ON DELETE CASCADE,
  quantita INTEGER NOT NULL DEFAULT 1 CHECK (quantita >= 1),
  unita TEXT,
  posizione TEXT CHECK (posizione IN ('AMBULANZA','BOMBOLINO','ZAINO')),
  note TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  is_synced INTEGER DEFAULT 0,
  mezzo TEXT
);

CREATE TABLE IF NOT EXISTS campi_servizio (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL,
  opzioni TEXT DEFAULT '[]',
  visibile INTEGER NOT NULL DEFAULT 1,
  ordine INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tessere (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  valore TEXT NOT NULL,
  tipo TEXT NOT NULL,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`

/**
 * Versione dello schema, salvata in `PRAGMA user_version`. Parte da 20 come
 * la versione Flutter, così un database aperto da tutte e due le app ha lo
 * stesso numero. Ogni cambiamento allo schema la fa salire di uno, con la sua
 * migrazione in MIGRAZIONI (stessa regola 7 del CLAUDE.md).
 */
export const VERSIONE_DB = 20

/** Versione dello schema completo SCHEMA_V20: da qui partono le migrazioni. */
export const VERSIONE_SCHEMA_BASE = 20

/**
 * Migrazioni dalla v21 in poi: la chiave è la versione di arrivo. Quelle fino
 * alla v20 restano solo nella versione Flutter: un database più vecchio della
 * v20 arriva qui solo come backup JSON, e le sue normalizzazioni vivono in
 * leggiBackup (backup/formato.ts).
 */
export const MIGRAZIONI: Record<number, string> = {}

/** Valori del sesso con cui parte il campo speciale (indicati dall'utente). */
const OPZIONI_SESSO = [
  { id: 'm', nome: 'M' },
  { id: 'f', nome: 'F' },
  { id: 'a', nome: 'A' },
]

/**
 * Campi personalizzati con cui parte un'installazione nuova: solo il campo
 * speciale sesso ed età, con id fisso perché sia uguale su ogni dispositivo
 * (come in _campiServizioIniziali della versione Flutter).
 */
export const CAMPI_SERVIZIO_INIZIALI = [
  { id: 'sesso_eta', nome: 'Sesso ed età', tipo: 'SESSO_ETA', opzioni: OPZIONI_SESSO },
]

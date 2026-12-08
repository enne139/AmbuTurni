// Tipi condivisi tra il worker SQLite, il client e i test.

/** Valore che si può legare a un parametro `?` o leggere da una colonna. */
export type Valore = string | number | null

/** Una riga letta dal database: nome colonna -> valore. */
export type Riga = Record<string, Valore>

/** Un'istruzione SQL coi suoi parametri, per le transazioni in blocco. */
export interface Istruzione {
  sql: string
  params?: Valore[]
}

/** Esito di una transazione in blocco con `tolleraErrori`. */
export interface EsitoBlocco {
  /** Un messaggio per ogni istruzione fallita (vuoto se è andato tutto bene). */
  errori: string[]
}

/**
 * Accesso asincrono al database. Nell'app passa dal worker (client.ts), nei
 * test da un database in memoria in Node (motore.ts): le funzioni che usano i
 * dati ricevono questa interfaccia e non sanno quale delle due hanno davanti.
 */
export interface Db {
  query<T = Riga>(sql: string, params?: Valore[]): Promise<T[]>
  exec(sql: string, params?: Valore[]): Promise<void>
  /**
   * Esegue le istruzioni in una sola transazione. Con `tolleraErrori` una
   * istruzione che fallisce (vincolo violato, colonna sbagliata) viene saltata
   * e contata, e le altre vanno avanti; senza, il primo errore annulla tutto.
   */
  blocco(istruzioni: Istruzione[], opzioni?: { tolleraErrori?: boolean }): Promise<EsitoBlocco>
}

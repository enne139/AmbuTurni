// Salvare e scegliere file nel browser. Nell'APK (Capacitor) queste due
// funzioni passeranno ai plugin Filesystem e Share: il resto dell'app non
// deve cambiare.

/** Scarica [contenuto] come file chiamato [nome]. */
export function salvaFile(contenuto: string | Blob, nome: string, tipo = 'application/json'): void {
  const url = URL.createObjectURL(contenuto instanceof Blob ? contenuto : new Blob([contenuto], { type: tipo }))
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Il download parte in modo asincrono: l'URL si libera dopo, non subito.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Fa scegliere un file e ne restituisce il testo, o null se si annulla. */
export function scegliFile(accept = 'application/json,.json'): Promise<string | null> {
  return new Promise((risolvi, rifiuta) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) {
        risolvi(null)
        return
      }
      file.text().then(risolvi, rifiuta)
    }
    // "cancel" esiste nei browser recenti: senza, una scelta annullata
    // lascerebbe la Promise in attesa per sempre (innocuo, ma sporco).
    input.addEventListener('cancel', () => risolvi(null))
    input.click()
  })
}

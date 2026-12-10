import { readFileSync } from 'node:fs'
import { ZXING_WASM_VERSION } from 'barcode-detector/ponyfill'
import { describe, expect, it } from 'vitest'

describe('rilevatoreCodici', () => {
  it('il .wasm servito dall’app è della versione di zxing-wasm che barcode-detector si aspetta', () => {
    const diretta = JSON.parse(readFileSync(new URL('../../node_modules/zxing-wasm/package.json', import.meta.url), 'utf8'))
    expect(diretta.version).toBe(ZXING_WASM_VERSION)
  })
})

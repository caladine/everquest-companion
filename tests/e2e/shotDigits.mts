/**
 * CHECKS THAT NEED THE SCREENSHOT READER'S EXACT FONT MATCH. Its letters are drawn with Windows' GDI (shot/fontAtlas.ts),
 * so off Windows the reader has OCR alone, which misreads some digits (11 as 1, 24 as 29). That is a known gap of the
 * Linux beta, not a passing test: off Windows such a check is PRINTED as a known gap with what was read, and does not
 * turn the run red (Linux and Mac plan, question 11). On Windows it is an ordinary check.
 */
import { check, note } from './appHarness.mjs'

export function checkDigits(name: string, ok: boolean, detail = ''): void {
  if (process.platform === 'win32') check(name, ok, detail)
  else note(`${ok ? 'reads right here' : 'KNOWN GAP off Windows'}: ${name} ${detail}`)
}

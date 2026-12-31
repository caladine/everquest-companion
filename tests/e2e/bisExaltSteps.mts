/**
 * ANOTHER ITEM'S EXALTATION IS LEFT OUT, AND SAID (owner, 2026-12-28): the step bis-sheet.e2e.mts runs. The reading is
 * unit-tested (tests/bisOwnRank.test.mts); what a window proves: the export's Worn socket reaches the sheet, so the worn item's
 * card, its hover and the line under the totals name what is not counted, and its two scores are one number.
 *
 * With "Owned only" on, so the worn ring is the FINGER 1 pick; that is put back.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'

const RING = '[data-testid="bis-cell"][data-cell="FINGER"]'
const COMPARE = '[data-testid="bis-compare"]'
const SAID = 'Not counted: +12 AC from the Salvaged Golem Plating exaltation in it, which can go in another item.'

/** The staged inventory export, its first worn ring's Worn socket now holding a Salvaged Golem Plating exaltation. */
export function socketRing(installDir: string, dump: string): void {
  const at = join(installDir, dump)
  const was = readFileSync(at, 'utf8')
  const now = was.replace(/^Fingers-Slot7\tDjarn's Amethyst Ring \(Exaltation\).*$/m, (row) => `${row.trimEnd()}\r\nFingers-Slot9\tSalvaged Golem Plating (Exaltation)\t1\t1\t10`)
  if (now === was) throw new Error('e2e: the inventory fixture has no worn ring to socket')
  writeFileSync(at, now)
}

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

export async function stepLeftOut(page: Page, shoot: (page: Page, name: string) => Promise<void>): Promise<void> {
  const totals = await settle(() => textOf(page, '[data-testid="bis-totals-left-out"]'), (t) => t !== '', { timeoutMs: 15_000 })
  check('under the totals, the exaltation the Worn column leaves out', totals === 'Worn does not count exaltations from other items: Salvaged Golem Plating +12 AC (FINGER 1).', totals)
  await page.click('[data-testid="bis-owned"]', { timeout: 15_000 })
  const card = await settle(() => textOf(page, `${RING} [data-testid="bis-left-out"]`), (t) => t !== '', { timeoutMs: 20_000 })
  check("the worn ring's card says what is not counted", card === SAID, card)
  await page.locator(RING).scrollIntoViewIfNeeded()
  await page.locator(RING).hover({ position: { x: 12, y: 8 } })
  await settle(() => countOf(page, `${COMPARE} [data-testid="bis-left-out"]`), (n) => n === 1, { timeoutMs: 10_000 })
  const hover = await textOf(page, COMPARE)
  check('and so does its hover', hover.includes(SAID), hover)
  const scores = [...hover.matchAll(/Djarn's Amethyst Ring(?: \+1)?(\d+\.\d)/g)].map((m) => m[1])
  check('the same item reads one score, worn and as the pick', scores.length === 2 && scores[0] === scores[1], `${scores.join(' / ')} in ${hover}`)
  await shoot(page, '0-exaltation-left-out')
  await page.mouse.move(2, 2)
  await page.locator('[data-testid="bis-totals-left-out"]').scrollIntoViewIfNeeded()
  await shoot(page, '0-exaltation-totals')
  await page.click('[data-testid="bis-owned"]', { timeout: 15_000 })
  await settle(() => countOf(page, COMPARE), (n) => n === 0, { timeoutMs: 10_000 })
}

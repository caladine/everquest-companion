/**
 * A BOW IS RANKED WITH ITS ARROW, AND STILL SHOWS ITS OWN STATS (Malkil, 2026-12-27; tests/bisBowArrow.test.mts has the
 * figures): the step bis-sheet.e2e.mts runs on a ranger's default board. What only a window can prove: the RANGE card draws
 * the bow's own damage, delay and ratio and the ratio with the arrow the AMMO card holds, and the next five are in the order
 * of the ratio each row shows. The classes and the board are put back.
 */
import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { putBack, withClasses } from './bisManaSteps.mjs'

const RANGE = '[data-testid="bis-cell"][data-cell="RANGE"]'
const ALONE = `${RANGE} [data-testid="bis-bow-alone"]`
const RATIO = `${RANGE} [data-testid="bis-next-ratio"]`
const SAID = /^Bow alone: DMG \d+, delay \d+, ratio ([\d.]+)With (.+): ratio ([\d.]+)$/

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

export async function stepBow(page: Page, shoot: (page: Page, name: string) => Promise<void>, open: (page: Page) => Promise<boolean>): Promise<void> {
  const was = await withClasses(page, ['RNG', 'WIZ', 'MAG'], open)
  await page.click('[data-testid="bis-reset"]', { timeout: 15_000 })
  const said = await settle(() => textOf(page, ALONE), (t) => SAID.test(t), { timeoutMs: 30_000 })
  const m = SAID.exec(said)
  check("a ranger's RANGE card shows the bow's own stats and its ratio with the arrow", m !== null && Number(m[3]) > Number(m[1]), said)
  const ammo = await textOf(page, '[data-testid="bis-cell"][data-cell="AMMO"] [data-testid="bis-cell-item"]')
  check('…and names the arrow the AMMO card holds', m !== null && ammo.includes(m[2]), `${m?.[2] ?? ''} / ${ammo}`)

  // With every card closed, the line under the totals names the item with a counted mod that came closest.
  const mods = await textOf(page, '[data-testid="bis-totals-mods"]')
  check('the closed page names the best placed item with a skill mod', /^Skill mods in the scores: best .+, worn .+\./.test(mods) && /[A-Z][a-z]+ \d+% = \+[\d.]+/.test(mods), mods)
  await page.locator('[data-testid="bis-totals-mods"]').scrollIntoViewIfNeeded()
  await shoot(page, '0-mods-line')

  await page.locator(RANGE).scrollIntoViewIfNeeded()
  await page.locator(RANGE).click({ position: { x: 12, y: 8 } })
  await settle(() => countOf(page, RATIO), (n) => n > 0, { timeoutMs: 10_000 })
  const rows = await page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent ?? ''), RATIO)
  const ratios = [Number(m?.[3]), ...rows.map((t) => Number(/^ratio ([\d.]+)/.exec(t)?.[1]))]
  check('the next bows stand in the order of the ratio shown, their own beside it', rows.some((t) => t.includes('(bow alone ')) && ratios.every((r, i) => i === 0 || r <= ratios[i - 1]), rows.join(' | '))
  await shoot(page, '0-bow-and-arrow')
  await page.locator(RANGE).click({ position: { x: 12, y: 8 } })
  check('back on the trio after the bow', await putBack(page, was, open))
}

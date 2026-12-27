/**
 * spellSetsPickSteps.mts — your own spell in a suggested gem, and what to do about the set (fork #57),
 * for spell-sets.e2e.mts.
 *
 * WIRING ONLY: which spells can be picked, how a pick is laid over, how buffs contest and what the
 * advice says are pinned by tests/spellSetOverrides.test.mts and tests/spellSetAdvice.test.mts. Here:
 * the picker puts the spell in the gem, it outlives the pane, the workbench's palette holds it too, Undo
 * takes it back, and the advice opens and lists.
 */

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { attrs, reveal, shoot } from './spellSetsSteps.mjs'

const GEM = '[data-testid="spell-suggest-gem"]'
const names = (page: Page): Promise<string[]> => attrs(page, GEM, 'data-spell')

/** Put the first pickable spell in the first Heals gem; the names after. */
async function pickFirst(app: ElectronApplication, page: Page, was: readonly string[]): Promise<string[]> {
  await page.locator('[data-testid="spell-suggest-pick"]').first().click()
  const free = '[data-testid="spell-suggest-pick-option"]:not([aria-disabled="true"])'
  await settle(() => countOf(page, free), (n) => n > 0, { timeoutMs: 10_000 })
  await shoot(app, page, '2-pick-open')
  await page.locator(free).first().click()
  return settle(() => names(page), (n) => n.join('|') !== was.join('|'), { timeoutMs: 10_000 })
}

/** STEP 2f: a pick, on the pane, after leaving it, and in the palette; then Undo. */
async function stepPick(app: ElectronApplication, page: Page): Promise<void> {
  const was = await names(page)
  const now = await pickFirst(app, page, was)
  check('2. Swap puts the picked spell in that gem, and no other gem moves', now[0] !== was[0] && now.slice(1).join('|') === was.slice(1).join('|'), `${was[0] ?? ''} -> ${now[0] ?? ''}`)
  const chip = await page.$eval('[data-testid="spell-suggest-picked"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. …and the gem names the spell it stands in for', chip === `yours, not ${was[0] ?? ''}`, chip)
  await page.click('[data-testid="spell-lines-pane-sets"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-palette-heal"]'), (n) => n === 1, { timeoutMs: 15_000 })
  await page.click('[data-testid="spell-sets-palette-heal"]')
  const palette = await settle(() => attrs(page, '[data-testid="spell-sets-palette-cell"]', 'data-spell'), (n) => n.join('|') === now.join('|'), { timeoutMs: 10_000 })
  check("2. …the workbench's Heals palette holds the same set", palette.join('|') === now.join('|'), palette.slice(0, 3).join(', '))
  await page.click('[data-testid="spell-sets-palette-buff"]')
  await page.click('[data-testid="spell-lines-pane-lines"]')
  const back = await settle(() => names(page), (n) => n.length > 0, { timeoutMs: 15_000 })
  check('2. …and the pick is still there after leaving the pane', back.join('|') === now.join('|'))
  await shoot(app, page, '2-pick-made')
  await page.click('[data-testid="spell-suggest-undo"]')
  const undone = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. Undo brings the suggested spell back', undone.join('|') === was.join('|'))
}

/** STEP 2g: the "To do" line opens on the next motes, a row's ranks open, and it all fits a 900 px window. */
async function stepAdvice(app: ElectronApplication, page: Page): Promise<void> {
  const line = await page.$eval('[data-testid="spell-advice-summary"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. a line says what to do about the set', line.startsWith('To do: '), line)
  check('2. …with its detail closed at first', (await countOf(page, '[data-testid="spell-advice-details"]')) === 0)
  await page.click('[data-testid="spell-advice-toggle"]')
  const rows = await settle(() => countOf(page, '[data-testid="spell-advice-row"]'), (n) => n > 0, { timeoutMs: 10_000 })
  check('2. …opened, it lists what the next motes buy', rows > 0, `${String(rows)} rows`)
  await page.locator('[data-testid="spell-advice-ranks"]').first().click()
  const rungs = await settle(() => countOf(page, '[data-testid="spell-advice-rung"]'), (n) => n > 0, { timeoutMs: 5_000 })
  check("2. …and a spell's every rank left, with its cost", rungs > 0, `${String(rungs)} ranks`)
  for (const width of [900, 1280]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await reveal(page, '[data-testid="spell-advice"]')
    await shoot(app, page, `2-advice-${String(width)}`)
  }
  await page.click('[data-testid="spell-advice-upgrades"] [role="button"]')
  const view = await settle(() => countOf(page, '[data-testid="spell-upgrades-view"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. …and the link opens Upgrades', view === 1)
  await page.click('[data-testid="tab-spellLines"]')
  await settle(() => countOf(page, '[data-testid="spell-advice-details"]'), (n) => n === 1, { timeoutMs: 15_000 })
  await page.click('[data-testid="spell-advice-toggle"]')
}

/** Both, on the Heals set the caller has open. */
export async function stepPicksAndAdvice(app: ElectronApplication, page: Page): Promise<void> {
  await page.click('[data-testid="spell-suggest-heal"]')
  await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === 'heal', { timeoutMs: 15_000 })
  await stepPick(app, page)
  await stepAdvice(app, page)
}

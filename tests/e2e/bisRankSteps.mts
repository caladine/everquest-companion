/**
 * A WORN ITEM'S OWN RANK (Malkil, 2026-12-28; shared/planner/ownRank.ts): the steps bis-sheet.e2e.mts runs. Which rank counts
 * where is unit-tested (tests/bisOwnRank.test.mts); what a window proves: the worn ranks of the inventory export reach the
 * cards, so a worn pick below the slider is purple, and "Keep higher ranks" gives one above it a "+N" badge, on and off again.
 *
 * With "Owned only" on, so worn items are among the picks whatever the item data holds; that and the slider are put back.
 */
import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'

const OWNED = '[data-testid="bis-owned"]'
const TIER = '[data-testid="bis-tier-slider"] input'
const KEEP = '[data-testid="bis-keep-rank"] input'
const BADGE = '[data-testid="bis-cell"] [data-testid="bis-own-rank"]'
const PURPLE = '[data-testid="bis-cell"][data-upgrade]'

const counted = (page: Page, sel: string, some: boolean): Promise<number> => settle(() => countOf(page, sel), (n) => n > 0 === some, { timeoutMs: 20_000 })

export async function stepKeepRank(page: Page): Promise<void> {
  await page.click(OWNED, { timeout: 15_000 })
  check('a worn pick below the slider is a purple card', (await counted(page, PURPLE, true)) > 0)
  // the slider to +0, under every worn rank
  await page.locator(TIER).press('Home', { timeout: 15_000 })
  check('with the slider at +0 no card is purple', (await counted(page, PURPLE, false)) === 0)
  check('and no card has a rank badge while Keep higher ranks is off', (await countOf(page, BADGE)) === 0 && !(await page.locator(KEEP).isChecked()))
  await page.locator(KEEP).click({ timeout: 15_000 })
  await counted(page, BADGE, true)
  const said = await page.locator(BADGE).allInnerTexts()
  check('Keep higher ranks gives a worn pick its "+N" badge', said.length > 0 && said.every((t) => /\+[1-9]\d*$/.test(t)), said.join(' / '))
  await page.locator(KEEP).click({ timeout: 15_000 })
  check('and off again takes it away', (await counted(page, BADGE, false)) === 0)
  await page.locator(TIER).press('End', { timeout: 15_000 })
  await page.click(OWNED, { timeout: 15_000 })
}

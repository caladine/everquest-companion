/**
 * SINGLE RESISTS ARE FOUND AT THE RESISTS CHIP (issues #39 and #65: two players asked for them with "Split resists" on
 * screen under the board). The Split button on the chip, the same choice in the chip's menu, Join in a single resist's
 * menu, and the old button still agreeing. The board ends as it began: joined, no tier changed.
 */
import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'

const JOINED = '[data-testid="bis-chip-RESISTS"]'
// By name: SV Void is a stat of its own and always on the board.
const FIVE = ['FIRE', 'COLD', 'MAGIC', 'DISEASE', 'POISON'].map((r) => `[data-testid="bis-chip-SV_${r}"]`).join(',')
const ON_CHIP = '[data-testid="bis-chip-split"]'
const IN_MENU = '[data-testid="bis-menu-split"]'
const MENU = '[data-testid="bis-chip-menu"]'
const CLICK = { timeout: 15_000 }

const chips = (page: Page, joined: number, five: number): Promise<boolean> =>
  settle(async () => (await countOf(page, JOINED)) === joined && (await countOf(page, FIVE)) === five, (ok) => ok, { timeoutMs: 10_000 })
const buttonOn = async (page: Page): Promise<string | null> => page.getAttribute('[data-testid="bis-split"]', 'aria-pressed')

export async function stepSplitResists(page: Page, shoot: (name: string) => Promise<void>): Promise<void> {
  check('Resists starts as one chip with a Split button on it', (await chips(page, 1, 0)) && (await countOf(page, ON_CHIP)) === 1)
  await shoot('split-0-joined')
  await page.click(ON_CHIP, CLICK)
  check('Split on the chip gives the five resists', await chips(page, 0, 5))
  check('...opens no menu, and the button under the board is on', (await countOf(page, MENU)) === 0 && (await buttonOn(page)) === 'true')
  await shoot('split-1-five')
  await page.click('[data-testid="bis-chip-SV_FIRE"]', CLICK)
  await page.waitForSelector(IN_MENU, { timeout: 10_000 })
  await shoot('split-2-join-menu')
  const spilled = await page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(`${q} button`)].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent ?? ''), MENU)
  check('every word in the menu fits its button', spilled.length === 0, spilled.join(', '))
  await page.click(IN_MENU, CLICK)
  check("a single resist's menu joins them again", (await chips(page, 1, 0)) && (await buttonOn(page)) === 'false')
  await page.click(JOINED, CLICK)
  await page.waitForSelector(IN_MENU, { timeout: 10_000 })
  await shoot('split-3-split-menu')
  await page.click(IN_MENU, CLICK)
  check("the Resists chip's menu splits them too", await chips(page, 0, 5))
  await page.click('[data-testid="bis-split"]', CLICK)
  check('the button under the board joins them', await chips(page, 1, 0))
}

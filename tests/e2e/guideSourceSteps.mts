/**
 * THE RUN IS MY LOG'S ONLY (owner, 2026-12-06: "remove current trio from developers that makes no
 * sense"). On Leveling > Guide, the "Current trio & journey" controls show under My log and are gone
 * under Developer's route; going back to My log brings them back with the chip as it was. Next
 * door to leveling.e2e.mts, which is at the repo's line budget.
 *
 * Then the line under My log for hours at a level the log does not state (2026-12-28): a ding to 12 on a
 * character last at 50 is a second loadout, so half an hour after the next login is left out, and said so.
 * With `EQ_E2E_SHOT=1` its picture goes to the run's artifacts.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { ARTIFACTS, check, note, settle, shotsAsked } from './appHarness.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { chipOn } from './chips.mjs'
import type { FixtureLog } from './logFixture.mjs'

const GUIDE_TAB = '[data-testid="leveling-tab-guide"]'
const STATS_TAB = '[data-testid="leveling-tab-stats"]'
const SOURCE_LOG = '[data-testid="guide-source-log"]'
const SOURCE_DEV = '[data-testid="guide-source-dev"]'
const JOURNEY = '[data-testid="guide-journey"]'
const RUN_ONLY = '[data-testid="guide-journey-only"]'

const UNKNOWN = '[data-testid="guide-unknown-level"]'

const journeyShown = (page: Page): Promise<number> => page.locator(JOURNEY).count()

/** The picture, with the window shown for it as bestSpellsSteps.mts does: once those cameras have shown and
 *  hidden the window, a capture of it hidden never returns. */
async function shoot(app: ElectronApplication, page: Page, file: string): Promise<void> {
  if (!shotsAsked()) return
  const setShown = (show: boolean): Promise<void> =>
    app.evaluate(({ BrowserWindow }, on) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.webContents.getURL().includes('kind='))
      if (on) w?.showInactive()
      else w?.hide()
    }, show)
  const path = join(ARTIFACTS, file)
  try {
    mkdirSync(ARTIFACTS, { recursive: true })
    await setShown(true)
    await page.locator(UNKNOWN).scrollIntoViewIfNeeded({ timeout: 5_000 })
    await page.screenshot({ path, timeout: 20_000 })
    note(`hours left out screenshot: ${path}`)
  } catch (err: unknown) {
    note(`hours left out screenshot unavailable - ${String(err)}`)
  } finally {
    await setShown(false).catch(() => undefined)
  }
}

/** Play after a loadout swap and a login: its half hour is in no row, and the line says so. */
async function stepUnknownLevel(app: ElectronApplication, page: Page, log: FixtureLog): Promise<void> {
  const t0 = Date.now()
  const say = (minute: number, ...lines: string[]): number => log.appendAt(new Date(t0 + minute * 60_000), ...lines)
  const kill = ['You gain experience! (1.50%)', 'You have slain a decaying skeleton!']
  say(1, 'You have entered Befallen.', 'You have gained a level! Welcome to level 12!')
  for (let m = 2; m <= 10; m++) say(m, ...kill)
  say(40, 'Welcome to EverQuest Legends!', 'You have entered Befallen.')
  for (let m = 41; m <= 71; m++) say(m, ...kill)
  const words = await settle(() => page.locator(UNKNOWN).textContent({ timeout: 500 }).catch(() => ''), (t) => (t ?? '').startsWith('0.5 '), { timeoutMs: 15_000 })
  check('My log says half an hour after a swap and a login is left out of Gold and Potential', (words ?? '').startsWith('0.5 of those hours are left out'), words ?? '')
  check('…with /who as a command to copy', (await page.locator(`${UNKNOWN} [data-testid="game-command"]`).count()) === 1)
  await shoot(app, page, 'guide-hours-left-out.png')
}

export async function stepGuideSource(app: ElectronApplication, page: Page, log: FixtureLog): Promise<void> {
  await page.click(GUIDE_TAB, { timeout: 15_000 })
  const mounted = await page.waitForSelector(SOURCE_DEV, { timeout: 15_000 }).then(() => true, () => false)
  if (!check('Leveling > Guide mounts with its source switch', mounted)) return
  await page.click(SOURCE_LOG)
  check('under My log the "Current trio & journey" controls show', (await settle(() => journeyShown(page), (n) => n > 0, { timeoutMs: 5_000 })) > 0)
  const wasOn = await chipOn(page, RUN_ONLY)
  await page.click(SOURCE_DEV)
  check("under Developer's route the run's controls are gone", (await settle(() => journeyShown(page), (n) => n === 0, { timeoutMs: 5_000 })) === 0)
  // The route's zone names wrap at spaces, never mid-word (owner, 2026-12-12: "NEVER happens again!").
  const route = await page.waitForSelector('[data-testid="guide-route"]', { timeout: 10_000 }).then(() => true, () => false)
  if (check("Developer's route draws the route", route)) await expectNoBrokenWords(page, '[data-testid="app-content"]', "Leveling guide, Developer's route")
  await page.click(SOURCE_LOG)
  const back = await settle(() => journeyShown(page), (n) => n > 0, { timeoutMs: 5_000 })
  check('back under My log they return', back > 0)
  if (back > 0) check('…with the chip as it was', wasOn !== null && (await chipOn(page, RUN_ONLY)) === wasOn)
  await stepUnknownLevel(app, page, log)
  // leave the tab on Stats, where the rest of the spec expects it
  await page.click(STATS_TAB)
}

// buffEchoSteps: Denon's Desperate Echo in the real app (fork issue #17).
//
// The rule is pinned in engine/crates/fold/tests/denon_echo.rs. What only the running app can show is
// what the player asked for: after a Dirge hits, the Echo is on the debuffs window with the mob's name,
// the Buffs tab's search finds it, its box works, and the bar is gone when the Dirge can hit again.
//
// WAIT FOR THE CONDITION, NEVER FOR THE CLOCK (wave E3). The run ends in the shipped mode, the search empty.

import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { timerRows, type TimerRow } from './buffTimerSteps.mjs'

const ECHO = "Denon's Desperate Echo"
const MOB = 'froglok jin shaman'
const MODE = '[data-testid="buffs-allow-mode"]'
const SEARCH = '[data-testid="buff-stats-search"] input'
const STATS_ROW = '[data-testid="buff-stats-row"]'
const BOX = `${STATS_ROW}[data-spell="${ECHO}"] [data-testid="buff-allow-check"]`

/** The player's own pair of lines for one mob hit. */
function dirgeHits(log: FixtureLog): void {
  log.appendAt(
    new Date(),
    `You hit ${MOB} for 2555 points of magic damage by Denon's Desperate Dirge VIII.`,
    'Froglok jin shaman staggers back a step.'
  )
}

const isEcho = (r: TimerRow): boolean => r.name === ECHO

/** `page` is the main window, `overlay` the DEBUFFS timer window. */
export async function stepDirgeEcho(page: Page, overlay: Page, log: FixtureLog): Promise<void> {
  dirgeHits(log)
  const seen = (await settle(() => timerRows(overlay), (r) => r.some(isEcho), { timeoutMs: 30_000 })).filter(isEcho)
  check('a Dirge hit puts one Echo bar on the debuffs window', seen.length === 1, JSON.stringify(seen))
  check('…naming the mob it is on', seen[0]?.target.includes(MOB), JSON.stringify(seen))
  check('…counting down from 12 seconds', seen[0]?.mode === 'countdown' && /^(\d|1[0-2])s$/.test(seen[0].time), JSON.stringify(seen))
  const over = await settle(() => timerRows(overlay), (r) => !r.some(isEcho), { timeoutMs: 30_000 })
  check('…and it leaves at its end, with no wear-off line in the log', !over.some(isEcho), JSON.stringify(over))

  await page.click('[data-testid="nav-buffs"]', { timeout: 15_000 })
  await settle(() => countOf(page, MODE), (n) => n === 1, { timeoutMs: 20_000 })
  await page.click(MODE, { timeout: 15_000 })
  await page.fill(SEARCH, 'desperate echo', { timeout: 15_000 })
  const found = await settle(() => countOf(page, BOX), (n) => n === 1, { timeoutMs: 20_000 })
  if (check("the Buffs tab's search finds the Echo, with a box", found === 1)) {
    await page.click(BOX, { timeout: 15_000 })
    dirgeHits(log)
    const only = await settle(() => timerRows(overlay), (r) => r.some(isEcho), { timeoutMs: 30_000 })
    check('…and once checked it is the one debuff the window draws', only.length === 1 && isEcho(only[0]), JSON.stringify(only))
  }
  await page.fill(SEARCH, '', { timeout: 15_000 })
  await page.click(MODE, { timeout: 15_000 })
}

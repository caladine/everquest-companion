// respawnStartOverSteps — "Start over" in the edit modal (2026-12-22, the scan of other EQL apps'
// asks, theme 2: "remove a mob", reset a learned time). Its own module because the spec that uses it
// (`respawn-timers.e2e.mts`) is at the factoring ceiling.
//
// WHAT ONLY THE REAL APP CAN SHOW: the button is in the modal, its press travels IPC, the store and
// the engine's watch list, and the clock of the kills before it leaves the Timers tab while the mob
// stays watched. The rule itself is pinned in tests/respawnStartOver.test.mts and
// engine/crates/fold/tests/respawn_start_over.rs.

import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'

const DIALOG = '[data-testid="respawn-edit-dialog"]'

/** Start over on the first clock the tab shows: its row goes, its watch stays and carries the time. */
export async function stepStartOver(
  page: Page,
  readWatches: (p: Page) => Promise<{ watches: { key: string; since?: number }[] }>
): Promise<void> {
  const mob = await settle(
    () => page.evaluate(() => document.querySelector('[data-testid="respawn-row"]')?.getAttribute('data-respawn-mob') ?? ''),
    (m) => m !== '',
    { timeoutMs: 30_000 }
  )
  const row = `[data-testid="respawn-row"][data-respawn-mob="${mob}"]`
  await page.click(`${row} [data-testid="respawn-edit"]`, { timeout: 15_000 })
  await page.mouse.move(0, 0)
  await settle(() => countOf(page, DIALOG), (n) => n === 1, { timeoutMs: 20_000 })
  check('the modal offers Start over', (await countOf(page, `${DIALOG} [data-testid="respawn-edit-start-over"]`)) === 1)
  await page.click(`${DIALOG} [data-testid="respawn-edit-start-over"]`, { timeout: 15_000 })
  const closed = await settle(() => countOf(page, DIALOG), (n) => n === 0, { timeoutMs: 20_000 })
  check('Start over closes the modal', closed === 0)
  const left = await settle(() => countOf(page, row), (n) => n === 0, { timeoutMs: 30_000 })
  check('the clock of the kills before it is gone', left === 0, `${mob}: ${String(left)} rows`)
  const watch = (await readWatches(page)).watches.find((w) => w.key === mob)
  check('the mob is still watched, and the watch carries the time', typeof watch?.since === 'number', JSON.stringify(watch))
}

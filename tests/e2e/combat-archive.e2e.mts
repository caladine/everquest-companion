/**
 * Headless Electron spec for PICKING A FIGHT FROM AN ARCHIVED LOG on the Combat tab (owner, 2026-12-22:
 * "selecting a mob in the history is not working for the fight combat, why can't i look up old stuff, it's
 * showing in the drop down but when i select it nothing is happening").
 *
 * The fixture's Nagafen fight is folded, Summarize and archive log is turned on and the log archived; after a
 * relaunch a short new fight goes into the fresh log. The fight picker then lists the archived fight after the
 * live one (log archive, step 4.7), and choosing it must open it to its summary (step 4.9): the archived pane
 * shows, and the picker's trigger names the archived fight. The same holds for a pick from the fight search.
 *
 * The bug: the global fight selection (shared/fightSelection.ts) knew only the engine's `e<n>` ids, so an
 * archived fight's `arch:<segment>:e<n>` was dropped by the renderer and by main, and the pick did nothing.
 * The rule is tests/fightSelection.test.mts.
 *
 * Run: `npm run test:e2e -- combat-archive`.
 */
import type { Page } from 'playwright-core'
import {
  buildIfStale,
  check,
  dumpArtifacts,
  failures,
  listedValues,
  openPicker,
  reportRun,
  selectorText,
  settle,
  settleGone,
  settleStable
} from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'

const NAV_OVERVIEW = '[data-testid="nav-overview"]'
const ARCHIVED_PANE = '[data-testid="archived-fight"]'
const PICKER = '[data-testid="fight-picker"]'
/** The fixture's one fight (tests/fixtures/e2e-copy.log). */
const OLD_MOB = 'Lord Nagafen'
/** The fresh log's fight, so the live list is not empty and the archived row is history under it. */
const NEW_MOB = 'a gnoll pup'

interface Bridge {
  eq: Record<string, (...a: unknown[]) => Promise<{ ok?: boolean; message?: string }>>
}

async function archiveTheLog(page: Page): Promise<boolean> {
  await page.evaluate(() => (window as unknown as Bridge).eq.setLogArchiveEnabled(true))
  const rotated = await page.evaluate(() => (window as unknown as Bridge).eq.logArchiveRotate())
  return check('the log is archived', rotated.ok === true, String(rotated.message))
}

const archivedIds = (ids: readonly string[]): string[] => ids.filter((v) => v.startsWith('arch:'))

/** Open the picker, wait for an archived row to be listed, and return the listed ids. */
async function listedWithArchive(page: Page): Promise<string[]> {
  await openPicker(page)
  return (await settle(() => listedValues(page), (ids) => archivedIds(ids).length > 0, { timeoutMs: 45_000 })) ?? []
}

/** Click a row and wait for the picker to close. */
async function pickRow(page: Page, id: string): Promise<void> {
  await page.click(`li[data-value="${id}"]`, { timeout: 15_000 })
  await settleGone(page, PICKER, { timeoutMs: 8_000 })
}

async function paneShown(page: Page): Promise<boolean> {
  return (await settle(() => page.isVisible(ARCHIVED_PANE).catch(() => false), (v) => v, { timeoutMs: 20_000 })) === true
}

async function stepBrowse(page: Page): Promise<void> {
  const ids = await listedWithArchive(page)
  const arch = archivedIds(ids)
  check('the picker lists the archived fight', arch.length >= 1, ids.join(', '))
  if (arch.length === 0) return
  await pickRow(page, arch[0])
  check('choosing the archived fight opens its summary', await paneShown(page))
  const trigger = await settleStable(() => selectorText(page), { timeoutMs: 10_000 })
  check('…and the picker names the archived fight', trigger.includes(OLD_MOB), trigger)
}

async function stepSearch(page: Page): Promise<void> {
  // Back to the live fight first, so the search pick has something to move.
  await openPicker(page)
  const live = (await listedValues(page)).find((v) => !v.startsWith('arch:'))
  if (live === undefined) {
    check('the picker lists the live fight', false)
    return
  }
  await pickRow(page, live)
  const gone = await settle(() => page.isVisible(ARCHIVED_PANE).catch(() => false), (v) => !v, { timeoutMs: 20_000 })
  check('choosing the live fight closes the archived summary', gone === false)
  await openPicker(page)
  await page.fill('[data-testid="fight-search"]', 'Nagafen')
  const hits = (await settle(() => listedValues(page), (ids) => archivedIds(ids).length > 0, { timeoutMs: 15_000 })) ?? []
  const arch = archivedIds(hits)
  check('searching the history finds the archived fight', arch.length >= 1, hits.join(', '))
  if (arch.length === 0) return
  await pickRow(page, arch[0])
  check('choosing the search hit opens its summary', await paneShown(page))
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  const userData = makeUserData()
  let page: Page | null = null
  try {
    const first = await launchOnFixture(log, { userData })
    try {
      const p = await mainWindow(first.app)
      await p.waitForSelector(NAV_OVERVIEW, { timeout: 60_000 })
      await archiveTheLog(p)
    } finally {
      await first.close()
    }
    const at = Date.now()
    log.appendAt(new Date(at), `You slash ${NEW_MOB} for 12 points of damage.`)
    log.appendAt(new Date(at + 2_000), `You slash ${NEW_MOB} for 14 points of damage.`)
    log.appendAt(new Date(at + 4_000), `You have slain ${NEW_MOB}!`)
    const second = await launchOnFixture(log, { userData })
    try {
      page = await mainWindow(second.app)
      await page.waitForSelector(NAV_OVERVIEW, { timeout: 60_000 })
      await page.click('[data-testid="nav-combat"]', { timeout: 60_000 })
      await page.waitForSelector('[data-testid="segment-select"]:not([disabled])', { timeout: 60_000 })
      await stepBrowse(page)
      await stepSearch(page)
      if (failures.length) await dumpArtifacts(page, 'combat-archive-FAIL')
    } finally {
      await second.close()
    }
  } finally {
    await removeUserData(userData)
    await log.dispose()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error', err)
  process.exitCode = 1
})

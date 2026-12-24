/**
 * Headless Electron spec for the Overview's "Needed here" card (plan 2026-12-22-competitor-features.md W8; the join is
 * shared/zoneNeeds.ts, pinned by tests/zoneNeeds.test.mts).
 *
 * WIRING ONLY: the card is on in a fresh install (owner Q29, 2026-12-22), reads the zone from the log, and its list CHANGES when the log shows
 * the player zone. The staged achievements dump (the committed Primitive_freeport fixture) leaves fifteen class
 * unlocks and Kerran closed: in The Plane of Sky the Sky quest givers hand out the class unlocks' rewards (Bard's Mask
 * of Song from Cilin Spellsinger), and on Kerra Isle the Kerran task's quest givers stand. A zone none of the plans
 * needs anything in (The Bazaar) is one quiet line.
 *
 * Run: `npm run test:e2e -- needed-here` (or node --import tsx this file).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'

const CARD = '[data-testid="overview-needed-here"]'
const textOf = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ')).catch(() => '')

async function onByDefault(page: Page): Promise<boolean> {
  const n = await settle(() => page.$$(CARD).then((e) => e.length), (c) => c === 1, { timeoutMs: 30_000 })
  return check('a fresh install shows the Needed here card without Customize (owner Q29)', n === 1, `${String(n)} card(s)`)
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-overview.log', { achievements: 'Primitive_freeport-Achievements.txt' })
  const userData = makeUserData()
  try {
    const { app, close } = await launchOnFixture(log, { userData })
    const page = await mainWindow(app)
    try {
      await waitHydrated(page)
      if (await onByDefault(page)) {
        log.append('You have entered The Plane of Sky.')
        const sky = await settle(() => textOf(page, CARD), (t) => t.includes('Bard (class)'), { timeoutMs: 60_000 })
        check('in The Plane of Sky: the zone is named and the Bard class unlock is handed out here', sky.includes('The Plane of Sky') && sky.includes('Bard (class)') && sky.includes('Cilin Spellsinger'), sky.slice(0, 200))
        check('…grouped under Unlocks, the first rows and a count of the rest', /Unlocks \(\d+\)/.test(sky) && sky.includes('more'), sky.slice(0, 200))
        await expectNoBrokenWords(page, CARD, 'Needed here, The Plane of Sky')

        log.append('You have entered Kerra Isle.')
        const kerra = await settle(() => textOf(page, CARD), (t) => t.includes('Kerran (race)'), { timeoutMs: 60_000 })
        check('zoning to Kerra Isle switches the list: the Kerran task is here, the Sky unlocks are gone', kerra.includes('Kerran (race)') && !kerra.includes('Bard (class)'), kerra.slice(0, 200))

        // The Bazaar: no mob, no giver, no step. (A hunting zone is seldom empty: with no class known yet, every class's
        // epic items count; owner Q28 narrows them to your own classes once the loadout is known.)
        log.append('You have entered The Bazaar.')
        const bazaar = await settle(() => textOf(page, CARD), (t) => t.includes('Nothing your plans need'), { timeoutMs: 60_000 })
        check('a zone with nothing to do is one quiet line', bazaar.includes('Nothing your plans need in The Bazaar.'), bazaar.slice(0, 200))
      }
      if (failures.length > 0) await dumpArtifacts(page, 'needed-here')
    } finally {
      await close()
    }
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

void main()

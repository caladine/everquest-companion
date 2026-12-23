/**
 * THE PLAYER'S WIKI KEY in the real app (owner, 2026-12-23; requirements/wiki-traffic.md). What tests/wikiKey.test.mts
 * cannot see: the notice's and the Gaps line's buttons land on the section, and the key goes through the PC's own
 * encryption (safeStorage), is not in the file or the window afterwards, survives a relaunch, and is gone after Delete.
 *
 * NOTHING IS SENT TO THE WIKI: the key is made up, and Test and Copy, the clicks that would read, are never pressed.
 * Pictures of the three screens go to the run's artifacts folder.
 *
 * Run: `npm run test:e2e -- wiki-key`
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { ROOT, buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle, settleCount, waitHydrated } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const KEY = 'made-up-e2e-key-000111222333'
const OUT = process.env.EQ_WIKI_KEY_SHOTS_DIR || join(ROOT, 'tests', 'e2e', 'artifacts', 'wiki-key-shots')

const stateOf = (page: Page): Promise<string> => page.$eval(id('wiki-key-state'), (el) => el.getAttribute('data-state') ?? '').catch(() => '')
const settledState = (page: Page, want: string): Promise<string> => settle(() => stateOf(page), (s) => s === want, { timeoutMs: 20_000 })

async function shoot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await page.waitForTimeout(600)
  await shootWindow(app, page, name, OUT)
}

/** Both ways in: the What's new notice and the Gaps line. Ends on the section. */
async function stepDoors(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(id('nav-gaps'), { timeout: 15_000 })
  check('the Gaps tab says no key is saved', (await settleCount(page, id('gaps-wiki-key-hint'), 1)) === 1)
  await shoot(app, page, 'gaps')
  await page.click(id('gaps-wiki-key-open'))
  check('its link opens the key section', (await settleCount(page, id('pref-wiki-key'), 1)) === 1)
  await page.click(id('nav-whatsnew'))
  await page.waitForSelector(id('whats-new-notice-wiki-key-2026-12'), { timeout: 20_000 })
  await shoot(app, page, 'whats-new')
  await page.click(id('whats-new-notice-open-wiki-key-2026-12'))
  check("the What's new notice's button opens it too", (await settleCount(page, id('pref-wiki-key'), 1)) === 1)
}

async function stepSave(app: ElectronApplication, page: Page, file: string): Promise<void> {
  check('no key to begin with', (await settledState(page, 'none')) === 'none')
  await page.fill(id('wiki-key-input'), KEY)
  await page.click(id('wiki-key-save'))
  check('the key is saved', (await settledState(page, 'saved')) === 'saved')
  const stored = existsSync(file) ? readFileSync(file, 'utf8') : ''
  check('its file holds ciphertext, never the key', stored !== '' && !stored.includes(KEY) && !Buffer.from((JSON.parse(stored) as { keyEnc: string }).keyEnc, 'base64').toString('latin1').includes(KEY))
  check('the box is empty again, and the window holds no key', (await page.inputValue(id('wiki-key-input'))) === '' && !(await page.content()).includes(KEY))
  await shoot(app, page, 'preferences')
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-toast.log')
  const userData = makeUserData()
  const file = join(userData, 'wiki-key.json')
  try {
    const first = await launchOnFixture(log, { userData })
    const page = await mainWindow(first.app)
    try {
      await waitHydrated(page)
      await stepDoors(first.app, page)
      await stepSave(first.app, page, file)
      if (failures.length > 0) await dumpArtifacts(page, 'wiki-key-first')
    } finally {
      await first.close()
    }
    const second = await launchOnFixture(log, { userData })
    const again = await mainWindow(second.app)
    try {
      await waitHydrated(again)
      await again.click(id('nav-gaps'), { timeout: 15_000 })
      await again.waitForSelector(id('gaps-domain'), { timeout: 20_000 })
      check('with a key saved the Gaps line is gone', (await settleCount(again, id('gaps-wiki-key-hint'), 0)) === 0)
      await again.click(id('nav-whatsnew'))
      await again.click(id('whats-new-notice-open-wiki-key-2026-12'), { timeout: 20_000 })
      check('the key is still saved after a relaunch', (await settledState(again, 'saved')) === 'saved')
      await again.click(id('wiki-key-delete'))
      check('Delete forgets it', (await settledState(again, 'none')) === 'none')
      check('…and its file is gone', !existsSync(file) && (await countOf(again, id('wiki-key-message'))) === 1)
      if (failures.length > 0) await dumpArtifacts(again, 'wiki-key-second')
    } finally {
      await second.close()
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

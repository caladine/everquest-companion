/**
 * WHAT THE CARTOGRAPHER STARTS WITH (shared/packLevels.ts START_LEVELS): merchants off in Towns, on elsewhere. The step
 * map-pack.e2e.mts runs before any level was touched. Who counts as untouched is unit-tested (tests/packLevels.test.mts); what a
 * window proves: the page says it at All zones and in Towns, the town's map has none, and one switch puts them on. Ends on All
 * zones with nothing apart.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (testId: string): string => `[data-testid="${testId}"]`

export interface TownsTools {
  /** South Qeynos on the preview */
  showTown: () => Promise<void>
  rest: (page: Page) => Promise<void>
  /** is a mark of this kind on the preview, once it is as wanted or the wait is over */
  seen: (kind: string, want: boolean) => Promise<boolean>
}

export async function stepTownsStart(app: ElectronApplication, page: Page, { showTown, rest, seen }: TownsTools): Promise<void> {
  const says = (what: string): Promise<string> => page.locator(id(what)).innerText({ timeout: 15_000 })
  const merchants = page.locator(id('maps-pack-kind-merchant'))
  check('All zones says merchants are off in Towns', /Off in Towns/.test(await says('maps-pack-apart-merchant')) && /Merchants are off in Towns/.test(await says('maps-pack-mix')) && /Own choices: Towns/.test(await says('maps-pack-own-list')))
  await showTown()
  await page.click(id('maps-pack-level-towns'), { timeout: 15_000 })
  await rest(page)
  check('a town starts without merchants', (await merchants.getAttribute('data-on')) === 'false' && !(await seen('merchant', false)))
  check('and that is Standard for Towns', (await page.locator(id('maps-pack-preset-standard')).getAttribute('aria-pressed')) === 'true')
  await shootWindow(app, page, 'towns-1-start')
  await merchants.scrollIntoViewIfNeeded({ timeout: 15_000 })
  await rest(page)
  await shootWindow(app, page, 'towns-2-switch')
  if (await resizeMainWindow(app, page, { width: 900, height: 700 })) {
    await expectNoBrokenWords(page, id('maps-pack-choices'), 'Cartographer, Towns, at 900 px')
    await merchants.scrollIntoViewIfNeeded({ timeout: 15_000 })
    await rest(page)
    await shootWindow(app, page, 'towns-3-900')
    await resizeMainWindow(app, page, { width: 1280, height: 860 })
  }
  await page.click(id('maps-pack-switch-merchant'), { timeout: 15_000 })
  check('one switch puts them on', (await settle(() => merchants.getAttribute('data-on'), (v) => v === 'true')) === 'true')
  await rest(page)
  check('and on the town map', await seen('merchant', true))
  check('and nothing is apart any more', (await settle(() => page.locator(id('maps-pack-own-list')).count(), (n) => n === 0)) === 0)
  await page.click(id('maps-pack-level-all'), { timeout: 15_000 })
}

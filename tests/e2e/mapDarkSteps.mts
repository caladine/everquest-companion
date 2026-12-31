/**
 * THE CARTOGRAPHER'S DARK SET (shared/mapInk.ts): the step map-pack.e2e.mts runs. The colours are unit-tested
 * (tests/mapInk.test.mts); what a window proves: the Dark choice reaches the preview and the writer, which makes a folder of its
 * own and leaves the light set as it was. Ends on Light, with the dark folder still there.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

const LIGHT = 'Community-Edition'
const DARK = 'Community-Edition-Dark'

const id = (testId: string): string => `[data-testid="${testId}"]`
const bytesOf = (dir: string): string => readdirSync(dir).sort().map((f) => `${f}\n${readFileSync(join(dir, f), 'latin1')}`).join('\n')

async function pickLook(page: Page, look: 'light' | 'dark'): Promise<boolean> {
  await page.click(id(`maps-pack-look-${look}`), { timeout: 15_000 })
  const seen = (): Promise<string | null> => page.locator(id('maps-pack-map')).getAttribute('data-look')
  return (await settle(seen, (v) => v === look, { timeoutMs: 15_000 })) === look
}

export async function stepDarkSet(page: Page, maps: string, generate: (page: Page) => Promise<string>): Promise<void> {
  const light = bytesOf(join(maps, LIGHT))
  check('the Dark choice turns the preview dark', await pickLook(page, 'dark'))
  check('it is the page\'s only Light / Dark choice', (await page.getByRole('button', { name: 'Dark', exact: true }).count()) === 1)
  check('and makes nothing before the press', !existsSync(join(maps, DARK)) && (await settle(() => page.locator(id('maps-pack-status')).getAttribute('data-state'), (v) => v === 'none')) === 'none')
  await generate(page)
  const made = existsSync(join(maps, DARK)) ? readdirSync(join(maps, DARK)).filter((f) => f.endsWith('.txt')) : []
  const names = readdirSync(join(maps, LIGHT)).filter((f) => f.endsWith('.txt'))
  check('the dark set is written, every map of the light one', made.length > 0 && made.sort().join() === names.sort().join(), `${String(made.length)} of ${String(names.length)}`)
  check('and the light set is left alone', bytesOf(join(maps, LIGHT)) === light)
  check('Light comes back with its own maps still current', (await pickLook(page, 'light')) && (await page.locator(id('maps-pack-stale')).count()) === 0)
}

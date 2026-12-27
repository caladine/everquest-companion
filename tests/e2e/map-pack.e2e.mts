/**
 * "GENERATE MAPS" ON THE MAPS TAB: the button, its question, the files it leaves in the game's maps folder, what the
 * player is told, and a second press on top of the first. The rules of the pack itself are tests/communityPack.test.mts.
 *
 * NEVER `stageFixture({ maps: true })` HERE: that junctions the REAL install's maps folder in, and this spec WRITES to it.
 * It makes a maps folder of its own in the staged install: copies of a few of the game's own maps when this machine has
 * the game (so the pictures show real ground), else squares drawn here.
 *
 * Run: `npm run test:e2e -- map-pack`. `EQ_E2E_SHOTS=<folder>` keeps the pictures.
 */
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, realMapPacks, stageFixture } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { shootWindow } from './windowShot.mjs'

const ZONES = ['dreadlands', 'commons', 'befallen'] as const
const PACK = 'Community-Edition'
const SQUARE = [
  'L -5000, -5000, 0, 5000, -5000, 0, 0, 0, 0',
  'L 5000, -5000, 0, 5000, 5000, 0, 0, 0, 0',
  'L 5000, 5000, 0, -5000, 5000, 0, 0, 0, 0',
  'L -5000, 5000, 0, -5000, -5000, 0, 0, 0, 0',
  ''
].join('\r\n')

const GENERATE = '[data-testid="maps-generate"]'
const CONFIRM = '[data-testid="maps-generate-confirm"]'
const RESULT = '[data-testid="maps-pack-result"]'

function stageOwnMaps(installDir: string): string {
  const maps = join(installDir, 'maps')
  mkdirSync(maps)
  const real = realMapPacks()
  for (const zone of ZONES) {
    const own = [`${zone}.txt`, `${zone}_1.txt`, `${zone}_2.txt`].filter((f) => real !== null && existsSync(join(real, f)))
    for (const f of own) copyFileSync(join(real ?? '', f), join(maps, f))
    if (own.length === 0) writeFileSync(join(maps, `${zone}.txt`), SQUARE, 'latin1')
  }
  return maps
}

/** Press the button, answer the question, and return what the result dialog says. */
async function generate(app: ElectronApplication, page: Page, shot: string): Promise<string> {
  await page.click(GENERATE, { timeout: 30_000 })
  await page.waitForSelector(CONFIRM, { timeout: 15_000 })
  await shootWindow(app, page, `${shot}-ask`)
  await page.click(CONFIRM, { timeout: 15_000 })
  await page.waitForSelector(RESULT, { timeout: 60_000 })
  await shootWindow(app, page, `${shot}-result`)
  const said = await page.locator(RESULT).innerText()
  await page.click(`${RESULT} button`, { timeout: 15_000 })
  await page.waitForSelector(RESULT, { state: 'detached', timeout: 15_000 })
  return said
}

async function openZone(page: Page, stem: string): Promise<boolean> {
  await page.click('[data-testid="maps-tab-map"]', { timeout: 30_000 })
  await page.click('[data-testid="maps-zone-filter"]', { timeout: 30_000 })
  for (const row of await page.$$('[data-testid="maps-zone-row"]')) {
    const own = await row.evaluate((el) => (el as HTMLElement).innerText.trim().split('\n').pop()?.trim() ?? '')
    if (own !== stem) continue
    await row.click({ timeout: 15_000 })
    const at = (): Promise<string> => page.evaluate(() => document.querySelector('[data-testid="maps-zone-chip"]')?.textContent?.trim() ?? '')
    return (await settle(at, (z) => z.includes(stem), { timeoutMs: 20_000 })).includes(stem)
  }
  await page.keyboard.press('Escape')
  return false
}

async function steps(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  const before = readdirSync(maps).sort()
  const bytes = before.map((f) => readFileSync(join(maps, f), 'latin1'))

  await page.click('[data-testid="nav-maps"]', { timeout: 30_000 })
  const said = await generate(app, page, 'map-pack-1')
  const pack = join(maps, PACK)
  const names = existsSync(pack) ? readdirSync(pack) : []
  for (const zone of ZONES) {
    check(`${zone} is written with its three layers`, ['', '_1', '_2', '_3'].every((n) => names.includes(`${zone}${n}.txt`)), names.join(' '))
  }
  check('the result names the folder', said.includes(pack), said)
  check('the result says how to pick it in game', said.includes(PACK) && said.includes('map window'), said)
  const layer1 = names.includes('dreadlands_1.txt') ? readFileSync(join(pack, 'dreadlands_1.txt'), 'latin1') : ''
  check('Dreadlands carries its succor point and its port landings', /Succor/.test(layer1) && /port/i.test(layer1), layer1.slice(0, 300))

  const again = await generate(app, page, 'map-pack-2')
  check('a second press writes over its own files', again.includes('Maps generated'), again)
  check(
    'the maps that were there are as they were',
    before.every((f, i) => readFileSync(join(maps, f), 'latin1') === bytes[i]) && readdirSync(maps).length === before.length + 1,
    readdirSync(maps).join(' ')
  )

  if (check('the Zone map opens Dreadlands', await openZone(page, 'dreadlands'))) {
    const ports = page.locator('[data-testid="maps-port"]')
    check('the Zone map marks the port landings the pack has', (await settle(() => ports.count(), (n) => n > 0, { timeoutMs: 20_000 })) > 0)
    await shootWindow(app, page, 'map-pack-zone')
  }
  if (await resizeMainWindow(app, page, { width: 900, height: 700 })) {
    await expectNoSidewaysScroll(page, [], 'the Maps tab at 900 px')
    await shootWindow(app, page, 'map-pack-900')
  } else note('the window would not go to 900 px: the narrow check is skipped')
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-maps.log')
  const maps = stageOwnMaps(log.installDir)
  // the one thing this spec must never do is write into the game: a link here would lead there
  if (lstatSync(maps).isSymbolicLink()) throw new Error('map-pack: the staged maps folder is a link')
  try {
    const run = await launchOnFixture(log)
    try {
      const page = await mainWindow(run.app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.waitForSelector('[data-testid="nav-maps"]', { timeout: 60_000 })
      await waitHydrated(page)
      await steps(run.app, page, maps)
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      if (failures.length) await dumpArtifacts(page, 'map-pack-FAIL')
    } finally {
      await run.close()
    }
  } finally {
    await log.dispose()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})

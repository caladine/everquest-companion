/**
 * THE MAPS TAB'S CARTOGRAPHER VIEW: the button, the files it leaves in the game's maps folder, the switches (kept, reset, a
 * kind taken off the maps by the next run) and what the tab says of the pack on disk. The rules of the pack itself are tests/communityPack.test.mts.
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
import { expectNoBrokenWords } from './layoutGuards.mjs'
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

const id = (testId: string): string => `[data-testid="${testId}"]`
const GENERATE = id('maps-generate')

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

/** Press the button and wait until the maps on disk are the ones the switches ask for. */
async function generate(page: Page): Promise<string> {
  await page.click(GENERATE, { timeout: 60_000 })
  await settle(() => page.locator(GENERATE).innerText(), (t) => /regenerate/i.test(t), { timeoutMs: 60_000 })
  await page.waitForSelector(id('maps-pack-stale'), { state: 'detached', timeout: 30_000 })
  return page.locator(id('maps-pack-status')).innerText()
}

const isOn = (page: Page, chip: string): Promise<string | null> => page.locator(id(chip)).getAttribute('data-on')

async function flip(page: Page, chip: string): Promise<void> {
  const was = await isOn(page, chip)
  await page.click(id(chip), { timeout: 15_000 })
  check(`${chip} switches`, (await settle(() => isOn(page, chip), (v) => v !== was, { timeoutMs: 10_000 })) !== was)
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

async function openCartographer(page: Page): Promise<void> {
  await page.click(id('nav-maps'), { timeout: 30_000 })
  await page.click(id('maps-tab-cartographer'), { timeout: 30_000 })
  await page.waitForSelector(id('maps-pack-status'), { timeout: 60_000 })
  // the counts are in: the button waits for them
  await page.waitForSelector(`${GENERATE}:not([disabled])`, { timeout: 60_000 })
}

/** The switches before anything is made: a finer kind on, and Reset. */
async function stepChoices(app: ElectronApplication, page: Page): Promise<void> {
  await shootWindow(app, page, 'cartographer-1-default')
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
  await flip(page, 'maps-pack-kind-guard')
  // off the chip, and its hover faded: the picture shows a switch that is on, not one being pointed at
  await page.mouse.move(700, 800)
  await page.waitForTimeout(500)
  await shootWindow(app, page, 'cartographer-2-choices')
  await page.click(id('maps-pack-reset'), { timeout: 15_000 })
  check('Reset puts the default back and goes away', (await settle(() => isOn(page, 'maps-pack-kind-guard'), (v) => v === 'false')) === 'false' && (await page.locator(id('maps-pack-reset')).count()) === 0)
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
}

/** The first pack, then one without a kind and without symbols: what is on disk and what the tab says of it. */
async function stepPack(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  const pack = join(maps, PACK)
  const one = (): string => (existsSync(join(pack, 'dreadlands_1.txt')) ? readFileSync(join(pack, 'dreadlands_1.txt'), 'latin1') : '')
  const said = await generate(page)
  await shootWindow(app, page, 'cartographer-3-generated')
  const names = existsSync(pack) ? readdirSync(pack) : []
  for (const zone of ZONES) {
    check(`${zone} is written with its three layers`, ['', '_1', '_2', '_3'].every((n) => names.includes(`${zone}${n}.txt`)), names.join(' '))
  }
  check('the tab names the folder', said.includes(pack), said)
  check('Dreadlands carries its succor point, its ports and their symbols', /Succor/.test(one()) && /port/i.test(one()) && /^L /m.test(one()), one().slice(0, 300))

  await flip(page, 'maps-pack-kind-succor')
  await flip(page, 'maps-pack-symbols')
  check('a changed choice says the maps in game need a new run', await page.waitForSelector(id('maps-pack-stale'), { timeout: 15_000 }).then(() => true, () => false))
  await generate(page)
  check('what is switched off is gone from the maps', !/Succor/.test(one()) && /port/i.test(one()) && !/^L /m.test(one()))
}

/** Away and back: the choice is kept, and the tab still knows the pack. */
async function stepKept(page: Page): Promise<void> {
  await page.click(id('nav-loot'), { timeout: 30_000 })
  await openCartographer(page)
  check('the choice is kept', (await isOn(page, 'maps-pack-kind-succor')) === 'false')
  check('the pack on disk is still told', (await page.locator(id('maps-pack-status')).getAttribute('data-state')) === 'ours')
  await page.click(id('maps-pack-reset'), { timeout: 15_000 })
  await generate(page)
}

/** The game's own maps change (a patch): the tab says so. Then a longer run, left and come back to: told as running, then as done. */
async function stepPatchAndLeave(page: Page, maps: string): Promise<void> {
  const big = readFileSync(join(maps, 'dreadlands.txt'))
  for (let i = 0; i < 150; i += 1) writeFileSync(join(maps, `zz${String(i)}.txt`), big)
  await page.click(id('nav-loot'), { timeout: 30_000 })
  await openCartographer(page)
  check("changed game maps ask for a new run", /game's own maps changed/.test(await page.locator(id('maps-pack-stale')).innerText({ timeout: 15_000 })))
  await page.click(GENERATE, { timeout: 60_000 })
  await page.click(id('maps-tab-voidlings'), { timeout: 15_000 })
  await page.click(id('maps-tab-cartographer'), { timeout: 15_000 })
  await page.waitForSelector(id('maps-pack-dir'), { timeout: 60_000 })
  const told = await page.locator(GENERATE).innerText()
  if (/generating/i.test(told)) check('a run come back to is told as running, not as unfinished', (await page.locator(id('maps-pack-stale')).count()) === 0)
  else note(`the run was over before the tab was back (${told}): the running state was not seen`)
  await page.waitForSelector(`${GENERATE}:not([disabled])`, { timeout: 120_000 })
  const now = await page.locator(id('maps-pack-status')).innerText()
  check('and the tab shows the new maps when it ends', /In game now/.test(now) && /153 zones/.test(now) && (await page.locator(id('maps-pack-stale')).count()) === 0, now)
}

async function stepNarrow(app: ElectronApplication, page: Page): Promise<void> {
  if (!(await resizeMainWindow(app, page, { width: 900, height: 700 }))) {
    note('the window would not go to 900 px: the narrow check is skipped')
    return
  }
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
  await expectNoSidewaysScroll(page, [id('maps-cartographer')], 'Cartographer at 900 px')
  await expectNoBrokenWords(page, id('maps-pack-choices'), 'Cartographer at 900 px')
  await shootWindow(app, page, 'cartographer-900')
  await resizeMainWindow(app, page, { width: 1280, height: 860 })
}

async function steps(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  const before = readdirSync(maps).sort()
  const bytes = before.map((f) => readFileSync(join(maps, f), 'latin1'))
  await resizeMainWindow(app, page, { width: 1280, height: 860 })
  await openCartographer(page)
  check('nothing is made before the press', !existsSync(join(maps, PACK)) && (await page.locator(id('maps-pack-status')).getAttribute('data-state')) === 'none')
  await stepChoices(app, page)
  await stepPack(app, page, maps)
  await stepKept(page)
  check(
    'the maps that were there are as they were',
    before.every((f, i) => readFileSync(join(maps, f), 'latin1') === bytes[i]) && readdirSync(maps).length === before.length + 1,
    readdirSync(maps).join(' ')
  )
  await stepNarrow(app, page)
  await stepPatchAndLeave(page, maps)

  await page.click(id('maps-pack-zone-link'), { timeout: 15_000 })
  check('the Zone map link opens the Zone map', (await page.locator(id('maps-tab-map')).getAttribute('aria-selected')) === 'true')
  if (check('the Zone map opens Dreadlands', await openZone(page, 'dreadlands'))) {
    const ports = page.locator(id('maps-port'))
    check('the Zone map marks the port landings the pack has', (await settle(() => ports.count(), (n) => n > 0, { timeoutMs: 20_000 })) > 0)
  }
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

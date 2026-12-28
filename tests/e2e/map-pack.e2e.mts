/**
 * THE MAPS TAB'S CARTOGRAPHER VIEW: the button, the files it leaves in the game's maps folder, the switches (kept, reset, a
 * kind taken off the maps by the next run), the preview, "Only", the class limit, the picks, and what the tab says of the pack on disk. The rules of the pack itself are tests/communityPack.test.mts.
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
import { stepDarkSet } from './mapDarkSteps.mjs'
import { stepTownsStart } from './mapTownsSteps.mjs'
import { shootWindow } from './windowShot.mjs'

const ZONES = ['dreadlands', 'commons', 'befallen', 'qeynos', 'ecommons', 'freportw', 'cabeast', 'newsebexp'] as const
const PACK = 'Community-Edition'
/** A machine without the game (CI) gets a plain box per zone, of the real map's extent (x from, x to, y from, y to, as the
 *  map files write them, rounded out). One size for all left Dreadlands' ports off the map and drew South Qeynos so small
 *  that its pins lay on each other. */
const EXTENTS: Record<(typeof ZONES)[number], readonly [number, number, number, number]> = {
  dreadlands: [-10400, 6200, -3600, 3000],
  commons: [-4300, 1800, -1300, 1200],
  befallen: [-200, 300, -100, 1100],
  qeynos: [-1100, 700, -700, 600],
  ecommons: [-5300, 1700, -2000, 3200],
  freportw: [-800, 1700, -1700, 800],
  cabeast: [-1400, 1200, -1400, 1100],
  newsebexp: [-600, 400, -700, 900]
}
function plainBox(zone: (typeof ZONES)[number]): string {
  const [x0, x1, y0, y1] = EXTENTS[zone]
  const wall = (ax: number, ay: number, bx: number, by: number): string => `L ${String(ax)}, ${String(ay)}, 0, ${String(bx)}, ${String(by)}, 0, 0, 0, 0`
  return [wall(x0, y0, x1, y0), wall(x1, y0, x1, y1), wall(x1, y1, x0, y1), wall(x0, y1, x0, y0), ''].join('\r\n')
}

const id = (testId: string): string => `[data-testid="${testId}"]`
const GENERATE = id('maps-generate')

function stageOwnMaps(installDir: string): string {
  const maps = join(installDir, 'maps')
  mkdirSync(maps)
  const real = realMapPacks()
  for (const zone of ZONES) {
    const own = [`${zone}.txt`, `${zone}_1.txt`, `${zone}_2.txt`].filter((f) => real !== null && existsSync(join(real, f)))
    for (const f of own) copyFileSync(join(real ?? '', f), join(maps, f))
    if (own.length === 0) writeFileSync(join(maps, `${zone}.txt`), plainBox(zone), 'latin1')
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

/** The mouse where nothing is pointed at, and a hover gone. */
async function rest(page: Page): Promise<void> {
  await page.mouse.move(5, 5)
  await page.waitForTimeout(500)
}

const labels = (page: Page): Promise<string[]> => page.locator(id('maps-pack-label')).evaluateAll((els) => els.map((e) => e.getAttribute('data-kind') ?? ''))

/** Another zone on the preview. */
async function previewZone(page: Page, name: string, stem: string): Promise<void> {
  const box = page.locator(`${id('maps-cartographer')} ${id('maps-zone-filter')}`)
  await box.click({ timeout: 15_000 })
  await box.fill(name)
  await page.locator(id('maps-zone-row')).filter({ hasText: stem }).first().click({ timeout: 15_000 })
  await page.waitForSelector(`${id('maps-pack-map')}[data-zone="${stem}"]`, { timeout: 30_000 })
}

const isOn = (page: Page, chip: string): Promise<string | null> => page.locator(id(chip)).getAttribute('data-on')

async function flip(page: Page, chip: string): Promise<void> {
  const was = await isOn(page, chip)
  await page.click(id(chip.replace('maps-pack-kind-', 'maps-pack-switch-')), { timeout: 15_000 })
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
  await page.waitForSelector(id('maps-tab-cartographer-beta'), { timeout: 30_000 })
  await page.click(id('maps-tab-cartographer'), { timeout: 30_000 })
  await page.waitForSelector(id('maps-pack-status'), { timeout: 60_000 })
  // the counts are in: the button waits for them
  await page.waitForSelector(`${GENERATE}:not([disabled])`, { timeout: 60_000 })
}

/** The switches before anything is made: a finer kind on, "Only" and Undo, and Standard. */
async function stepChoices(app: ElectronApplication, page: Page): Promise<void> {
  await previewZone(page, 'South Qeynos', 'qeynos')
  await rest(page)
  await shootWindow(app, page, 'cartographer-1-default')
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
  await flip(page, 'maps-pack-kind-guard')
  await page.click(id('maps-pack-only-banker'), { timeout: 15_000 })
  const only = await settle(() => labels(page), (l) => l.length > 0 && l.every((k) => k === 'banker'), { timeoutMs: 15_000 })
  check('Only leaves just that kind on the preview', only.length > 0 && only.every((k) => k === 'banker'), only.join(' ').slice(0, 200))
  check('and just that switch', (await page.locator('[data-testid^="maps-pack-kind-"][data-on="true"]').count()) === 1)
  await rest(page)
  await shootWindow(app, page, 'cartographer-bankers')
  await page.click(id('maps-pack-undo'), { timeout: 15_000 })
  check('Undo brings the mix back, the guards too', (await settle(() => isOn(page, 'maps-pack-kind-guard'), (v) => v === 'true')) === 'true' && (await isOn(page, 'maps-pack-kind-merchant')) === 'true')
  await page.click(id('maps-pack-preset-standard'), { timeout: 15_000 })
  check('Standard puts the default back', (await settle(() => isOn(page, 'maps-pack-kind-guard'), (v) => v === 'false')) === 'false' && (await page.locator(id('maps-pack-preset-standard')).getAttribute('aria-pressed')) === 'true')
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
}

/** Quest NPCs of one class: two presses in the menu's way, and fewer of them at each narrower reading. */
async function stepClass(app: ElectronApplication, page: Page): Promise<void> {
  const total = async (): Promise<number> => Number((await page.locator(id('maps-pack-count-quest')).innerText()).split('\n')[0].replace(/\D/g, ''))
  await page.click(id('maps-pack-only-quest'), { timeout: 15_000 })
  const all = await settle(total, (n) => n > 0, { timeoutMs: 15_000 })
  await page.click(id('maps-pack-quest-classes'), { timeout: 15_000 })
  await page.click(id('maps-pack-quest-classes-MNK'), { timeout: 15_000 })
  await page.keyboard.press('Escape')
  const monk = await settle(total, (n) => n < all, { timeoutMs: 15_000 })
  check('only the monk quest NPCs are left', monk > 0 && monk < all / 5, `${String(monk)} of ${String(all)}`)
  await page.click(`${id('maps-pack-elsewhere')} button`, { timeout: 15_000 })
  const theirs = await settle(() => labels(page), (l) => l.includes('quest'), { timeoutMs: 20_000 })
  check('a zone with none of them leads to one that has some', theirs.includes('quest'), theirs.join(' '))
  await rest(page)
  await shootWindow(app, page, 'cartographer-monk')
  await page.click(id('maps-pack-scope-shared'), { timeout: 15_000 })
  const shared = await settle(total, (n) => n > monk, { timeoutMs: 15_000 })
  check('quests shared with other classes add more', shared > monk && shared < all, `${String(shared)}`)
  await page.click(id('maps-pack-preset-standard'), { timeout: 15_000 })
  check('a starting point lifts the class limit', (await settle(() => page.locator(id('maps-pack-quest-classes')).getAttribute('data-classes'), (v) => v === '')) === '')
}

async function addPick(page: Page, words: string, kind: 'npc' | 'quest'): Promise<string> {
  await page.locator(id('maps-pack-pick-search')).fill(words)
  const option = page.locator(`${id('maps-pack-pick-option')}[data-pick^="${kind}:"]`).first()
  const pick = (await option.getAttribute('data-pick', { timeout: 15_000 })) ?? ''
  await option.click({ timeout: 15_000 })
  await page.waitForSelector(`${id('maps-pack-pick')}[data-pick="${pick}"]`, { timeout: 15_000 })
  return pick
}

/** A few picks with every kind off: they are what the files hold, and all of it. */
async function stepPicks(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  await previewZone(page, 'South Qeynos', 'qeynos')
  await addPick(page, 'Trumpy Irontoe', 'npc')
  await addPick(page, 'Cassius Messus', 'npc')
  await addPick(page, 'The Lost Circle', 'quest')
  await page.click(id('maps-pack-only-pick'), { timeout: 15_000 })
  const drawn = await settle(() => labels(page), (l) => l.length > 0 && l.every((k) => k === 'pick'), { timeoutMs: 15_000 })
  check('only the picks are on the preview', drawn.length > 0 && drawn.every((k) => k === 'pick'), drawn.join(' '))
  await rest(page)
  await shootWindow(app, page, 'cartographer-picks')
  await generate(page)
  const text = (n: string): string => readFileSync(join(maps, PACK, `qeynos${n}.txt`), 'latin1')
  check('the pick is in the files', /Trumpy_Irontoe/.test(text('_1')), text('_1').slice(0, 300))
  check('and nobody else is', !/^P /m.test(text('_2')) && !/^P /m.test(text('_3')))
  await page.locator(id('maps-pack-pick-remove')).first().click({ timeout: 15_000 })
  check('a removed pick asks for a new run', await page.waitForSelector(id('maps-pack-stale'), { timeout: 15_000 }).then(() => true, () => false))
  await page.click(id('maps-pack-picks-clear'), { timeout: 15_000 })
  check('Remove all empties the list', (await settle(() => page.locator(id('maps-pack-pick')).count(), (n) => n === 0)) === 0)
  await page.click(id('maps-pack-picks-undo'), { timeout: 15_000 })
  check('and Undo brings them back', (await settle(() => page.locator(id('maps-pack-pick')).count(), (n) => n === 2)) === 2)
  await page.click(id('maps-pack-preset-standard'), { timeout: 15_000 })
}

/** The first pack, then one without a kind and without symbols: what is on disk and what the tab says of it. */
async function stepPack(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  const pack = join(maps, PACK)
  const one = (): string => (existsSync(join(pack, 'dreadlands_1.txt')) ? readFileSync(join(pack, 'dreadlands_1.txt'), 'latin1') : '')
  await previewZone(page, 'Dreadlands', 'dreadlands')
  await rest(page)
  await generate(page)
  await page.click(id('maps-pack-contents'), { timeout: 15_000 })
  const said = await page.locator(id('maps-pack-status')).innerText()
  await page.click(id('maps-pack-contents'), { timeout: 15_000 })
  await shootWindow(app, page, 'cartographer-3-generated')
  const files = existsSync(pack) ? readdirSync(pack) : []
  for (const zone of ZONES) {
    check(`${zone} is written with its three layers`, ['', '_1', '_2', '_3'].every((n) => files.includes(`${zone}${n}.txt`)), files.join(' '))
  }
  check('the tab names the folder', said.includes(pack), said)
  check('Dreadlands carries its succor point, its ports and their symbols', /Succor/.test(one()) && /port/i.test(one()) && /^L /m.test(one()), one().slice(0, 300))

  await flip(page, 'maps-pack-kind-succor')
  await flip(page, 'maps-pack-symbols')
  check('a changed choice says the maps in game need a new run', await page.waitForSelector(id('maps-pack-stale'), { timeout: 15_000 }).then(() => true, () => false))
  await generate(page)
  check('what is switched off is gone from the maps', !/Succor/.test(one()) && /port/i.test(one()) && !/^L /m.test(one()))
}

const names = (page: Page): Promise<string[]> => page.locator(id('maps-pack-label')).evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
const levelIs = (page: Page): Promise<string> => page.locator(`${id('maps-pack-level')} [aria-pressed="true"]`).innerText()

/** Bankers with their coin, the whole town and up close. */
async function stepBank(app: ElectronApplication, page: Page): Promise<void> {
  await previewZone(page, 'South Qeynos', 'qeynos')
  await page.click(id('maps-pack-level-zone'), { timeout: 15_000 })
  await page.click(id('maps-pack-only-banker'), { timeout: 15_000 })
  await settle(() => labels(page), (l) => l.length > 0 && l.every((k) => k === 'banker'), { timeoutMs: 15_000 })
  await rest(page)
  await shootWindow(app, page, 'bank-1-whole-town')
  const map = await page.locator(id('maps-pack-map')).boundingBox()
  const at = await page.locator(id('maps-pack-label')).first().boundingBox()
  if (map !== null && at !== null) {
    await page.mouse.move(at.x + at.width / 2, at.y + at.height)
    for (let i = 0; i < 6; i += 1) {
      await page.mouse.wheel(0, -240)
      await page.waitForTimeout(80)
    }
  }
  await rest(page)
  await shootWindow(app, page, 'bank-2-close')
  await flip(page, 'maps-pack-kind-parcel')
  await rest(page)
  const both = await settle(() => labels(page), (l) => l.includes('parcel'), { timeoutMs: 15_000 })
  check('parcel vendors go on beside the bankers', both.includes('parcel') && both.includes('banker'), both.join(' '))
  await shootWindow(app, page, 'parcel-2-close')
  await page.locator(`${id('maps-pack-map')}`).focus()
  await page.keyboard.press('0')
  await rest(page)
  await shootWindow(app, page, 'parcel-1-whole-town')
  await page.click(id('maps-pack-undo'), { timeout: 15_000 })
  await page.click(id('maps-pack-level-all'), { timeout: 15_000 })
}

/** Merchants off in the towns and on outside, one town apart from that, the list of what differs, and every way back. */
async function stepLevels(app: ElectronApplication, page: Page, maps: string): Promise<void> {
  const text = (stem: string): string => readFileSync(join(maps, PACK, `${stem}_3.txt`), 'latin1')
  const seen = async (kind: string, want: boolean): Promise<boolean> => (await settle(() => labels(page), (l) => l.length > 0 && l.includes(kind) === want, { timeoutMs: 15_000 })).includes(kind)
  check('a first look is for all zones', /all zones/i.test(await levelIs(page)))
  await stepTownsStart(app, page, { showTown: () => previewZone(page, 'South Qeynos', 'qeynos'), rest, seen })
  await previewZone(page, 'East Commonlands', 'ecommons')
  const outside = (await names(page)).length
  await page.click(id('maps-pack-level-towns'), { timeout: 15_000 })
  await page.click(id('maps-pack-show-town'), { timeout: 15_000 })
  check('Towns leads to a town', (await page.locator(id('maps-pack-map')).getAttribute('data-zone', { timeout: 15_000 })) !== 'ecommons')
  await previewZone(page, 'West Freeport', 'freportw')
  check('West Freeport shows its merchants', await seen('merchant', true))
  await flip(page, 'maps-pack-kind-merchant')
  // a switch pointed at shows what it would add
  await rest(page)
  check('Towns without merchants: the town in the preview has none', !(await seen('merchant', false)), (await page.locator(`${id('maps-pack-label')}[data-kind="merchant"]`).allInnerTexts()).join(' / '))
  check('and the switch says it is its own', /Own choice/.test(await page.locator(id('maps-pack-own-merchant')).innerText({ timeout: 15_000 })))
  await shootWindow(app, page, 'levels-2-towns-merchants-off')
  await previewZone(page, 'East Commonlands', 'ecommons')
  check('outside nothing moved', (await seen('merchant', true)) && (await names(page)).length === outside)

  await previewZone(page, 'West Freeport', 'freportw')
  await page.click(id('maps-pack-level-zone'), { timeout: 15_000 })
  await flip(page, 'maps-pack-kind-merchant')
  await flip(page, 'maps-pack-kind-quest')
  await rest(page)
  check('one town can be apart from Towns', (await seen('merchant', true)) && !(await seen('quest', false)))
  await rest(page)
  await shootWindow(app, page, 'levels-3-one-zone')

  await page.click(id('maps-pack-level-all'), { timeout: 15_000 })
  check('All zones says where it does not hold', /Off in Towns/.test(await page.locator(id('maps-pack-apart-merchant')).innerText({ timeout: 15_000 })) && (await isOn(page, 'maps-pack-kind-merchant')) === 'true')
  await previewZone(page, 'East Commonlands', 'ecommons')
  await page.click(id('maps-pack-own-list'), { timeout: 15_000 })
  check('the list names both places', (await page.locator(id('maps-pack-own')).evaluateAll((els) => els.map((e) => e.getAttribute('data-level')))).join() === 'towns,freportw')
  await rest(page)
  await shootWindow(app, page, 'levels-4-list')
  await page.locator(`${id('maps-pack-own')}[data-level="freportw"] button`).first().click({ timeout: 15_000 })
  await page.waitForSelector(`${id('maps-pack-map')}[data-zone="freportw"]`, { timeout: 15_000 })
  check('a press on one opens it, with its switches', /West Freeport/i.test(await levelIs(page)))

  await generate(page)
  const shop = /^P .*, {2}0, 110, 0, {2}1, .*$/m
  const said = ['ecommons', 'freportw', 'qeynos'].map((z) => shop.exec(text(z))?.[0] ?? 'none').join(' / ')
  check('in the files: merchants outside and in West Freeport, none in the other town', shop.test(text('ecommons')) && shop.test(text('freportw')) && !shop.test(text('qeynos')), said)

  await page.click(id('maps-pack-level-all'), { timeout: 15_000 })
  await page.click(id('maps-pack-only-banker'), { timeout: 15_000 })
  check('"Only" for all zones leaves the others their own', (await page.locator(id('maps-pack-own')).count()) === 2)
  await page.click(id('maps-pack-undo'), { timeout: 15_000 })
  await page.click(id('maps-pack-own-clear-all'), { timeout: 15_000 })
  check('Clear all empties the list', (await settle(() => page.locator(id('maps-pack-own-list')).count(), (n) => n === 0)) === 0)
  await page.click(id('maps-pack-undo'), { timeout: 15_000 })
  check('and Undo brings it back whole', (await settle(() => page.locator(id('maps-pack-own-list')).count(), (n) => n === 1)) === 1 && (await page.locator(id('maps-pack-stale')).count()) === 0)
  await page.click(id('maps-pack-own-clear-all'), { timeout: 15_000 })

  await previewZone(page, 'South Qeynos', 'qeynos')
  const quiet = page.locator(id('maps-pack-crowd-off'))
  check('a crowded town offers to quiet the towns, by name', /all towns/i.test(await quiet.innerText({ timeout: 15_000 })), await quiet.innerText().catch(() => ''))
  await rest(page)
  await shootWindow(app, page, 'levels-5-crowded')
  await quiet.click({ timeout: 15_000 })
  check('and does just that', (await isOn(page, 'maps-pack-kind-merchant')) === 'true' && /Off in Towns/.test(await page.locator(id('maps-pack-apart-merchant')).innerText({ timeout: 15_000 })))
  await page.click(id('maps-pack-undo'), { timeout: 15_000 })
  check('with a way back', (await settle(() => page.locator(id('maps-pack-own-list')).count(), (n) => n === 0)) === 0)
}

/** Away and back: the choice is kept, and the tab still knows the pack. */
async function stepKept(page: Page): Promise<void> {
  await page.click(id('nav-loot'), { timeout: 30_000 })
  await openCartographer(page)
  check('the choice is kept', (await isOn(page, 'maps-pack-kind-succor')) === 'false')
  check('the pack on disk is still told', (await page.locator(id('maps-pack-status')).getAttribute('data-state')) === 'ours')
  await page.click(id('maps-pack-preset-standard'), { timeout: 15_000 })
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
  await page.waitForSelector(`${id('maps-pack-status')}[data-state]`, { timeout: 60_000 })
  const told = await page.locator(GENERATE).innerText()
  if (/generating/i.test(told)) check('a run come back to is told as running, not as unfinished', (await page.locator(id('maps-pack-stale')).count()) === 0)
  else note(`the run was over before the tab was back (${told}): the running state was not seen`)
  await page.waitForSelector(`${GENERATE}:not([disabled])`, { timeout: 120_000 })
  await page.click(id('maps-pack-contents'), { timeout: 15_000 })
  const now = await page.locator(id('maps-pack-status')).innerText()
  check('and the tab shows the new maps when it ends', /In game now/.test(now) && /158 zones/.test(now) && (await page.locator(id('maps-pack-stale')).count()) === 0, now)
}

async function stepNarrow(app: ElectronApplication, page: Page): Promise<void> {
  if (!(await resizeMainWindow(app, page, { width: 900, height: 700 }))) {
    note('the window would not go to 900 px: the narrow check is skipped')
    return
  }
  await page.click(id('maps-pack-more'), { timeout: 15_000 })
  await expectNoSidewaysScroll(page, [id('maps-cartographer')], 'Cartographer at 900 px')
  await expectNoBrokenWords(page, id('maps-pack-choices'), 'Cartographer at 900 px')
  await page.locator(id('maps-pack-quest-classes')).scrollIntoViewIfNeeded({ timeout: 15_000 })
  await rest(page)
  const map = await page.locator(id('maps-pack-map')).boundingBox()
  check('at 900 px the map stays in view while the choices scroll', map !== null && map.y >= 0 && map.y < 250, JSON.stringify(map))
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
  await stepClass(app, page)
  await stepBank(app, page)
  await stepLevels(app, page, maps)
  await stepPack(app, page, maps)
  await stepKept(page)
  await stepPicks(app, page, maps)
  await generate(page)
  check(
    'the maps that were there are as they were',
    before.every((f, i) => readFileSync(join(maps, f), 'latin1') === bytes[i]) && readdirSync(maps).length === before.length + 1,
    readdirSync(maps).join(' ')
  )
  await stepDarkSet(page, maps, generate)
  await stepNarrow(app, page)
  await stepPatchAndLeave(page, maps)

  await page.click(id('maps-pack-zone-link'), { timeout: 15_000 })
  check('the Zone map link opens the Zone map', (await page.locator(id('maps-tab-map')).getAttribute('aria-selected')) === 'true')
  if (check('the Zone map opens Dreadlands', await openZone(page, 'dreadlands'))) {
    const ports = page.locator(id('maps-port'))
    check('the Zone map marks the port landings the pack has', (await settle(() => ports.count(), (n) => n > 0, { timeoutMs: 20_000 })) > 0)
  }
  await stepServices(app, page)
  await stepNewSebilis(app, page)
}

/** The town the owner looked at in game: its services on button 1, apart from the merchants of button 3. */
async function stepNewSebilis(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(id('maps-tab-cartographer'), { timeout: 15_000 })
  await previewZone(page, 'New Sebilis', 'newsebexp')
  await page.click(id('maps-pack-preset-town'), { timeout: 15_000 })
  const all = await settle(() => labels(page), (l) => l.includes('parcel') && l.includes('merchant'), { timeoutMs: 15_000 })
  check('banker, parcel vendor and Constructed Potential are on its map', ['banker', 'parcel', 'construct'].every((k) => all.includes(k)), all.join(' '))
  await rest(page)
  await shootWindow(app, page, 'newseb-1-town')
  await page.click(id('maps-pack-layer-3'), { timeout: 15_000 })
  const few = await settle(() => labels(page), (l) => !l.includes('merchant'), { timeoutMs: 15_000 })
  check('with button 3 off they stay and the crowd goes', ['banker', 'parcel', 'construct'].every((k) => few.includes(k)) && !few.includes('merchant') && !few.includes('guildmaster'), few.join(' '))
  await rest(page)
  await shootWindow(app, page, 'newseb-2-button-3-off')
}

/** The Zone map's own bankers and parcel vendors: off at first, each NPC one mark, the same press as a pin, with the sidebar closed too, and kept. */
async function stepServices(app: ElectronApplication, page: Page): Promise<void> {
  const [bankers, parcels] = [id('maps-show-banker'), id('maps-show-parcel')]
  const marks = (service: string): Promise<number> => page.locator(`${id('maps-mob-pin')}[data-service="${service}"]`).count()
  const pins = (): Promise<number> => page.locator(id('maps-mob-pin')).count()
  if (!check('the Zone map opens South Qeynos', await openZone(page, 'qeynos'))) return
  const before = await settle(pins, (n) => n > 0, { timeoutMs: 20_000 })
  check('both start off', (await page.locator(bankers).getAttribute('data-on')) === 'false' && (await page.locator(parcels).getAttribute('data-on')) === 'false' && (await marks('banker')) + (await marks('parcel')) === 0)
  await page.click(bankers, { timeout: 15_000 })
  await page.click(parcels, { timeout: 15_000 })
  check('two bankers and two parcel vendors are marked', (await settle(() => marks('banker'), (n) => n === 2)) === 2 && (await settle(() => marks('parcel'), (n) => n === 2)) === 2)
  check('none is there twice', (await pins()) === before, `${String(await pins())} of ${String(before)}`)
  await rest(page)
  await shootWindow(app, page, 'zone-qeynos-both')
  // the word beside the succor point's letter lies over a pin where the font is wide (Linux): it must let the mouse through
  const [letter, word] = await page.locator(id('maps-succor')).evaluate((mark) =>
    [mark.firstElementChild, mark.lastElementChild].map((el) => {
      const r = (el ?? mark).getBoundingClientRect()
      return mark.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    })
  )
  check('the Succor letter has its hover, and its word takes no pin\'s place', letter && !word, `letter ${String(letter)}, word ${String(word)}`)
  await page.locator(`${id('maps-mob-pin')}[data-service="parcel"]`).first().hover({ timeout: 15_000 })
  const hover = await page.locator(id('maps-mob-pin-name')).innerText({ timeout: 15_000 })
  check('its hover says the service, and that it is not confirmed', /Parcels and Auction House/.test(hover) && /not confirmed/.test(hover), hover)
  await shootWindow(app, page, 'zone-qeynos-hover')
  await page.click(id('maps-pane-close'), { timeout: 15_000 })
  check('with the sidebar closed only they are left', (await settle(pins, (n) => n === 4)) === 4)
  await page.locator(`${id('maps-mob-pin')}[data-service="parcel"]`).first().click({ timeout: 15_000 })
  const card = await page.locator(id('maps-mob-card-pinned')).innerText({ timeout: 15_000 })
  check('a press opens the same card', /Parcels and Auction House/.test(card), card.slice(0, 200))
  await page.click(id('maps-mob-card-close'), { timeout: 15_000 })
  await page.click(id('maps-pane-open'), { timeout: 15_000 })
  await page.click(id('nav-loot'), { timeout: 30_000 })
  await page.click(id('nav-maps'), { timeout: 30_000 })
  await page.click(id('maps-tab-map'), { timeout: 30_000 })
  check('both are remembered', (await page.locator(bankers).getAttribute('data-on', { timeout: 30_000 })) === 'true' && (await page.locator(parcels).getAttribute('data-on')) === 'true')
  if (check('the Zone map opens Cabilis', await openZone(page, 'cabeast'))) {
    check('the one who hands parcels out there is marked', (await settle(() => marks('parcel'), (n) => n === 1, { timeoutMs: 20_000 })) === 1)
    await rest(page)
    await shootWindow(app, page, 'zone-cabilis-both')
  }
  if (check('the Zone map opens New Sebilis Expedition', await openZone(page, 'newsebexp'))) {
    check('its banker, its parcel vendor and the Constructed Potential are marked', (await settle(() => marks('construct'), (n) => n === 1, { timeoutMs: 20_000 })) === 1 && (await marks('banker')) === 1 && (await marks('parcel')) === 1)
    await page.locator(`${id('maps-mob-pin')}[data-service="construct"]`).hover({ timeout: 15_000 })
    const does = await page.locator(id('maps-mob-pin-name')).innerText({ timeout: 15_000 })
    check('its hover says what it does', /two motes or fragments/.test(does), does)
    await shootWindow(app, page, 'zone-newseb-construct')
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

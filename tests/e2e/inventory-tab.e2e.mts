/**
 * Headless Electron spec for STATS/DATA > INVENTORY (fork #34, manlaan; the owner, 2026-12-16: "I think
 * inventory as a tab, and then on the gear > character tab you can add a comment/llink somehwere on the page
 * also"; requirements/inventory.md).
 *
 * The rules are pinned without a window in tests/inventoryTab.test.mts. This proves the WIRING:
 *   - the newest export reaches the tab through main, with its age, place buttons for the lanes it has (the
 *     Dragon's Hoard and sockets too) and a tag saying what an item is for;
 *   - a place, a use, the search and Clear filters narrow the list and put it back;
 *   - Keep and Junk stay over a reload, press off again, and never open the item;
 *   - a picked column is drawn and stays; a row opens the item's page and Back returns;
 *   - Gear > Character's line opens the tab;
 *   - the four price columns (Vendor and Manual by default, Wiki and Bazaar in the picker) read the merchants' best
 *     sale or offer, the wiki's merchant value and his own Auction House sale, the defaults fit 1100 px, and a price
 *     typed in a Manual cell lands in the Auction House watchlist (the values: tests/itemPrice.test.mts).
 *
 * Run: `npm run test:e2e -- inventory-tab`. `EQ_E2E_SHOTS=<folder>` takes pictures; `EQ_E2E_INVENTORY=<file>`
 * lists another export instead (pictures only, no counts checked).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const VIEW = '[data-testid="inventory-view"]'
const ROW = '[data-testid="inventory-row"]'
const COUNT = '[data-testid="inventory-count"]'
const at = (id: string): string => `[data-testid="${id}"]`

/** Hand-written in the client's shape: `Hoard <n>` and `-Slot<n>` rows as the owner's exports spell them. */
const DUMP = [
  'Location\tName\tID\tCount\tSlots',
  'Head\tCrown of Rile +4\t1\t1\t10',
  'Head-Slot7\tBatfang Headband (Exaltation)\t2\t1\t0',
  'General 1\tSpacious Rucksack\t3\t1\t24',
  'General 1-Slot1\tBone Chips\t13073\t20\t0',
  'General 1-Slot2\tBone Chips\t13073\t7\t0',
  'General 1-Slot3\tMinotaur Blood\t4\t1\t0',
  'General 1-Slot4\tAn Item Nobody Wrote Down\t5\t1\t0',
  'General 1-Slot5\tHead of Sir Edwin Motte\t8\t1\t0',
  'Bank1\tMinotaur Blood\t4\t3\t0',
  'Personal-Depot1\tSpider Silk\t13099\t40\t0',
  'Hoard 1\tSilken Strands\t6\t1\t0',
  '',
  'KeyRing\tName\tID',
  'Equipment\tCloak of Flames\t7'
].join('\r\n')

/** One row per name and place: the twelve rows above, less one (two stacks of Bone Chips are one). */
const LISTED = 11
/** Everywhere: those, and the Currencies place's window rows and tokens (37 + 8; tests/e2e/inventory-currencies.e2e.mts). */
const ALL = LISTED + 45

let APP: ElectronApplication | null = null

const HOUR = 3_600_000

/**
 * What the log knows of prices: an Auction House sale of ten Spider Silk and a merchant's lower offer for it; three
 * offers for Minotaur Blood, the best one not taken, and a sale at a lower one; a stack of Bone Chips sold, priced for
 * one by the offer before it.
 */
function prices(log: FixtureLog): void {
  const now = Date.now()
  log.appendAt(new Date(now - 30 * HOUR), 'Your Auction House listing of Spider Silk x10 sold for 50 platinum. After commission, 47 platinum has been sent to your parcels.')
  log.appendAt(new Date(now - 29 * HOUR), "Klok Koglin told you, 'I'll give you 2 gold per Spider Silk'", "Klok Koglin told you, 'I'll give you 1 platinum 5 gold for the Minotaur Blood.'")
  log.appendAt(new Date(now - 28 * HOUR), "Klok Sass told you, 'I'll give you 2 platinum 5 gold for the Minotaur Blood.'")
  log.appendAt(new Date(now - 27 * HOUR), "Klok Koglin told you, 'I'll give you 2 platinum for the Minotaur Blood.'", 'You receive 2 platinum from Klok Koglin for the Minotaur Blood(s).')
  log.appendAt(new Date(now - 26 * HOUR), "Klok Koglin told you, 'I'll give you 3 copper per Bone Chips'", 'You receive 6 copper from Klok Koglin for the Bone Chips(s).')
}

/** A picture of the hidden window (docs/community/agent/WORKFLOW.md, "Screenshots of the hidden app"), at `width` x 860 when given. */
async function shoot(p: Page, name: string, width?: number): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  try {
    const win = await APP.browserWindow(p)
    const b64 = await win.evaluate(async (w, size) => {
      if (size !== undefined) w.setContentSize(size, 860)
      const b = w.getContentBounds()
      const rect = { x: 0, y: 0, width: b.width, height: b.height }
      for (const ms of [300, 300]) {
        w.webContents.invalidate()
        await w.webContents.capturePage(rect, { stayHidden: true })
        await new Promise((r) => setTimeout(r, ms))
      }
      w.webContents.invalidate()
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    }, width)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}${width === undefined ? '' : `-${String(width)}`}.png`), Buffer.from(b64, 'base64'))
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

const text = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText).catch(() => '')
const appears = (p: Page, sel: string, ms = 30_000): Promise<boolean> =>
  p.waitForSelector(sel, { timeout: ms }).then(
    () => true,
    () => false
  )
const counted = (p: Page, want: string): Promise<string> => settle(() => text(p, COUNT), (t) => t === want, { timeoutMs: 15_000 })
const rowOf = (p: Page, name: string) => p.locator(ROW, { hasText: name }).first()

async function openTab(p: Page): Promise<boolean> {
  if (!check('the app lands on the nav', await appears(p, at('nav-inventory'), 60_000))) return false
  await p.click(at('nav-inventory'), { timeout: 30_000 })
  return check('Stats/Data > Inventory opens', await appears(p, VIEW))
}

async function stepLists(p: Page): Promise<void> {
  const all = `${String(ALL)} of ${String(ALL)}`
  check('one row per item and place', (await counted(p, all)) === all, await text(p, COUNT))
  check("the export's age is shown", await appears(p, at('inventory-outputfile'), 10_000))
  for (const place of ['worn', 'bags', 'bank', 'depot', 'hoard', 'keyring', 'socket', 'Currencies']) check(`a ${place} button`, (await countOf(p, at(`inventory-place-${place}`))) === 1)
  const none = await settle(() => text(p, at('inventory-use-chip-none')), (t) => !t.includes('…'), { timeoutMs: 30_000 })
  check('No known use counts the two Minotaur Blood rows', none === 'No known use (2)', none)
  check('a made-up item reads Not on the wiki', (await rowOf(p, 'An Item Nobody Wrote Down').innerText()).includes('Not on the wiki'))
  check('a stack in two slots is one row', (await rowOf(p, 'Bone Chips').innerText()).includes('27'))
  check('an exaltation says what it is in', /Exaltation[\s\S]*In Crown of Rile \+4/.test(await rowOf(p, 'Batfang Headband').innerText()))
  await shoot(p, '1-list')
}

async function stepFilters(p: Page): Promise<void> {
  await p.click(at('inventory-use-chip-none'))
  check('No known use lists its two rows', (await counted(p, `2 of ${String(ALL)}`)).startsWith('2 of'))
  await p.click(at('inventory-place-bank'))
  check('…and the bank one of them', (await counted(p, `1 of ${String(ALL)}`)).startsWith('1 of'))
  check('the pressed buttons say so', (await p.$$eval(`${VIEW} [aria-pressed="true"]`, (els) => els.length)) === 2)
  await p.click(at('inventory-clear-filters'))
  check('Clear filters lists everything again', (await counted(p, `${String(ALL)} of ${String(ALL)}`)).startsWith(String(ALL)))
  await p.fill(at('inventory-search'), 'phara dar')
  check('a mob in the search finds what it drops', (await counted(p, `1 of ${String(ALL)}`)).startsWith('1 of') && (await rowOf(p, 'Crown of Rile').count()) === 1)
  await p.click(at('inventory-search-clear'))
}

async function stepMarks(p: Page): Promise<void> {
  const junk = rowOf(p, 'Minotaur Blood').locator(at('inventory-mark-junk'))
  await junk.click()
  const marked = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (2)', { timeoutMs: 8_000 })
  check('Junk marks the item in both places, and the row stays put', marked === 'Marked junk (2)' && (await countOf(p, VIEW)) === 1, marked)
  check('a socket row has no marks', (await rowOf(p, 'Batfang Headband').locator(at('inventory-mark-junk')).count()) === 0)
  await p.click(at('inventory-columns-toggle'))
  await p.click(at('inventory-columns-option-ac'))
  await p.keyboard.press('Escape')
  check('the AC column is drawn', await appears(p, at('inventory-sort-ac'), 8_000))
  await shoot(p, '2-marked')
  await p.reload()
  if (!(await openTab(p))) return
  const kept = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (2)', { timeoutMs: 15_000 })
  check('the mark and the column survive a reload', kept === 'Marked junk (2)' && (await countOf(p, at('inventory-sort-ac'))) === 1, kept)
  await rowOf(p, 'Minotaur Blood').locator(at('inventory-mark-junk')).click()
  const off = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (0)', { timeoutMs: 8_000 })
  check('pressed again the mark goes', off === 'Marked junk (0)', off)
}

/** The window's content at `width` x 860. */
async function sized(p: Page, width: number): Promise<void> {
  if (APP === null) return
  const win = await APP.browserWindow(p)
  await win.evaluate((w, size) => w.setContentSize(size, 860), width)
}

/** The columns picker: each named column pressed once (on to off, or off to on). */
async function pick(p: Page, cols: readonly string[]): Promise<void> {
  await p.click(at('inventory-columns-toggle'))
  for (const c of cols) await p.click(at(`inventory-columns-option-${c}`))
  await p.keyboard.press('Escape')
}

/** Each header's drawn width, `Vendor 60`, and how far the list scrolls sideways. */
async function widths(p: Page): Promise<{ heads: string; over: number }> {
  const heads = await p.$$eval(`${at('inventory-table')} thead th`, (ths) => ths.map((th) => `${(th as HTMLElement).innerText.trim() || '-'} ${String(Math.round(th.getBoundingClientRect().width))}`).join(', '))
  const over = await p.$eval(at('inventory-list'), (el) => el.scrollWidth - el.clientWidth)
  return { heads, over }
}

/** The four price columns: each its own source, the defaults at 1100 px, a price typed in place. */
async function stepPrice(p: Page): Promise<void> {
  await pick(p, ['ac'])
  const cell = (name: string, col: string) => rowOf(p, name).locator(at(`inventory-price-${col}`))
  const reads = async (name: string, col: string, want: string): Promise<boolean> => {
    const got = await settle(() => cell(name, col).innerText().then((t) => t.trim()), (t) => t === want, { timeoutMs: 15_000 })
    return check(`${col} of ${name} reads ${want || 'nothing'}`, got === want, got)
  }
  check('Vendor and Manual are on by default, Wiki and Bazaar are not', (await countOf(p, at('inventory-sort-vendor'))) === 1 && (await countOf(p, at('inventory-sort-manual'))) === 1 && (await countOf(p, at('inventory-sort-wiki'))) === 0 && (await countOf(p, at('inventory-sort-bazaar'))) === 0)
  await reads('Minotaur Blood', 'vendor', '2.5p')
  await reads('Spider Silk', 'vendor', '0.2p')
  await reads('Bone Chips', 'vendor', '3c')
  await reads('Spacious Rucksack', 'vendor', '')
  const hover = (await cell('Minotaur Blood', 'vendor').getAttribute('title')) ?? ''
  check('the Vendor hover names the best sale and the best offer', hover.includes('Most a merchant paid you for one: 2p') && hover.includes('Most a merchant offered for one: 2.5p'), hover)
  console.log(`vendor hover: ${hover.replace(/\n/g, ' | ')}`)
  await sized(p, 1100)
  const small = await settle(() => widths(p), (w) => w.over <= 0, { timeoutMs: 5_000 })
  console.log(`1100 default columns: ${small.heads}; over ${String(small.over)}`)
  check('at 1100 the default table needs no sideways scroll', small.over <= 0, String(small.over))
  await shoot(p, '7-vendor-defaults', 1100)
  await pick(p, ['wiki', 'bazaar'])
  await reads('Minotaur Blood', 'wiki', '4p')
  await reads('Cloak of Flames', 'wiki', '51.4p')
  await reads('Cloak of Flames', 'vendor', '')
  await reads('Spider Silk', 'bazaar', '5p')
  check('the Auction House sale is Bazaar, never Vendor', (await cell('Spider Silk', 'vendor').innerText()).trim() === '0.2p')
  await sized(p, 1600)
  const wide = await settle(() => widths(p), (w) => w.over <= 0, { timeoutMs: 5_000 })
  console.log(`1600 all four: ${wide.heads}; over ${String(wide.over)}`)
  check('at 1600 all four need no sideways scroll', wide.over <= 0, String(wide.over))
  await shoot(p, '7-vendor-all', 1600)
  await cell('Bone Chips', 'manual').click()
  await p.fill(at('inventory-price-input'), '2.5k')
  await shoot(p, '7-vendor-manual-edit', 1100)
  await p.keyboard.press('Enter')
  await reads('Bone Chips', 'manual', '2,500p')
  check('a typed price is Manual only', (await cell('Bone Chips', 'vendor').innerText()).trim() === '3c')
  const stack = (await cell('Bone Chips', 'manual').getAttribute('title')) ?? ''
  check('the hover has the stack', stack.includes('27 of them: 67,500p'), stack)
  const stored = await p.evaluate(async () => (await window.eq.getBazaarWatch()).entries.map((w) => `${w.item}|${String(w.tier)}|${String(w.price)}`))
  check('…kept in the Auction House watchlist', stored.includes('Bone Chips|0|2500'), stored.join(', '))
  await cell('Bone Chips', 'manual').click()
  await p.fill(at('inventory-price-input'), '9k')
  await p.keyboard.press('Escape')
  const kept = await reads('Bone Chips', 'manual', '2,500p')
  check('Escape leaves the price as it was', kept && (await countOf(p, at('inventory-price-input'))) === 0)
  await pick(p, ['wiki', 'bazaar'])
  check('Wiki and Bazaar hide again', (await countOf(p, at('inventory-sort-wiki'))) === 0 && (await countOf(p, at('inventory-sort-bazaar'))) === 0)
}

/** The Currencies place beside the price columns (2026-12-17): its rows draw nothing in the four price columns, and the
 *  default table, Everywhere and Currencies pressed, still fits 1100 px. */
async function stepCurrencies(p: Page): Promise<void> {
  await sized(p, 1100)
  const all = await settle(() => widths(p), (w) => w.over <= 0, { timeoutMs: 5_000 })
  check('Everywhere, the default columns with the currency rows fit 1100', all.over <= 0, `${all.heads}; over ${String(all.over)}`)
  await shoot(p, '4-everywhere-prices', 1100)
  await p.click(at('inventory-place-Currencies'))
  await settle(() => countOf(p, at('currency-paste-bar')), (n) => n === 1, { timeoutMs: 10_000 })
  const cur = await settle(() => widths(p), (w) => w.over <= 0, { timeoutMs: 5_000 })
  check('Currencies pressed, the default table fits 1100', cur.over <= 0, `${cur.heads}; over ${String(cur.over)}`)
  const prices = await p.$$eval(`${ROW}[data-lane="Currencies"] td[data-testid^="inventory-price-"], ${ROW}[data-lane="Currencies"] td`, (tds) => tds.length)
  const filled = await p.$$eval(`${ROW}[data-lane="Currencies"]`, (trs) => trs.filter((tr) => [...tr.querySelectorAll('td')].slice(-3).some((td) => (td.textContent ?? '').trim() !== '')).length)
  check('a currency row draws nothing in Vendor, Manual or Mark', prices > 0 && filled === 0, String(filled))
  await shoot(p, '5-currencies-prices', 1100)
  await p.click(at('inventory-place-Currencies'))
}

/** Every tag in the drawn Used for cells, and the ones cut: a chip past its cell's inner edge, or its label ellipsized;
 *  and the Used for cells whose words are cut (wider than the cell). */
async function usedForCut(p: Page): Promise<{ tags: string[]; cutTags: string[]; cutCells: string[] }> {
  return p.$$eval(`${ROW} [data-testid="inventory-use"]`, (cells) => {
    // no named helper in here: the bundler wraps one in `__name`, which the page does not have
    const tags: string[] = []
    const cutTags: string[] = []
    const cutCells: string[] = []
    for (const cell of cells) {
      const box = cell.getBoundingClientRect()
      const inner = box.right - parseFloat(getComputedStyle(cell).paddingRight)
      for (const chip of Array.from(cell.querySelectorAll('.MuiChip-root'))) {
        const label = chip.querySelector('.MuiChip-label')
        const words = (chip.textContent ?? '').trim()
        tags.push(words)
        if (chip.getBoundingClientRect().right > inner + 0.5 || (label !== null && label.scrollWidth > label.clientWidth + 0.5)) cutTags.push(`${words} (${String(Math.round(box.width))} px)`)
      }
      if (cell.scrollWidth > cell.clientWidth + 1) cutCells.push(`${(cell.textContent ?? '').trim()} (${String(Math.round(box.width))} px)`)
    }
    return { tags, cutTags, cutCells }
  })
}

/** USED FOR IS NEVER CUT (owner, 2026-12-17, at a wide window: "things are cut off"; the epic chip read "Necromancer
 *  E...", a currency row "PoSky Plane ..."): at 1100 px every tag is whole and the defaults still need no sideways
 *  scroll; at 1600 px nothing in the column is cut. Everywhere (the epic row) and Currencies pressed. */
async function stepUsedFor(p: Page): Promise<void> {
  for (const place of ['all', 'Currencies']) {
    if (place === 'Currencies') await p.click(at('inventory-place-Currencies'))
    for (const width of [1100, 1600]) {
      await sized(p, width)
      const w = await settle(() => widths(p), (x) => x.over <= 0, { timeoutMs: 5_000 })
      const cut = await settle(() => usedForCut(p), (c) => c.tags.length > 0 && c.cutTags.length === 0, { timeoutMs: 5_000 })
      console.log(`used for ${place} ${String(width)}: ${w.heads}; over ${String(w.over)}; ${String(cut.tags.length)} tags; cut cells ${cut.cutCells.join(' | ') || 'none'}`)
      check(`${place} at ${String(width)}: no sideways scroll`, w.over <= 0, `${w.heads}; over ${String(w.over)}`)
      check(`${place} at ${String(width)}: every tag in Used for is whole`, cut.tags.length > 0 && cut.cutTags.length === 0, cut.cutTags.join(' | '))
      if (place === 'all') check(`${place} at ${String(width)}: the epic chip reads Necromancer Epic`, cut.tags.includes('Necromancer Epic'), cut.tags.join(', '))
      if (width === 1600) check(`${place} at 1600: nothing in Used for is cut`, cut.cutCells.length === 0, cut.cutCells.join(' | '))
      await shoot(p, `8-usedfor-${place === 'all' ? 'everywhere' : 'currencies'}`, width)
    }
    if (place === 'Currencies') await p.click(at('inventory-place-Currencies'))
  }
}

async function stepDoors(p: Page): Promise<void> {
  await rowOf(p, 'Crown of Rile').click()
  const title = await p.waitForSelector(at('loot-detail-title'), { timeout: 15_000 }).then((e) => e.textContent(), () => null)
  check("a row opens the item's page", title !== null && title.includes('Crown of Rile'), String(title))
  await p.click(at('loot-back')).catch(() => undefined)
  check('Back returns to the list', await appears(p, VIEW, 15_000))
  await p.click(at('nav-gear'))
  await p.click(at('tab-character')).catch(() => undefined)
  if (!check('Gear > Character has the line', await appears(p, at('character-carry-open-inventory'), 20_000))) return
  await shoot(p, '3-character')
  await p.click(at('character-carry-open-inventory'))
  check('…and it opens the Inventory tab', await appears(p, VIEW, 15_000))
  check('with a way back to Character', (await text(p, at('inventory-back'))).toLowerCase().includes('back to character'))
}

/** Pictures of another export: the widest table at two window widths. */
async function tour(p: Page): Promise<void> {
  await settle(() => text(p, at('inventory-use-chip-none')), (t) => !t.includes('…'), { timeoutMs: 60_000 })
  console.log(`tour: ${await text(p, COUNT)} | ${(await text(p, VIEW)).split('\n').slice(0, 60).join(' | ')}`)
  await shoot(p, 'real-1-all')
  await p.click(at('inventory-place-bags'))
  await shoot(p, 'real-2-bags')
  await p.click(at('inventory-columns-toggle'))
  for (const c of ['spot', 'slot', 'ac', 'dmg', 'stats', 'era', 'drops', 'flags']) await p.click(at(`inventory-columns-option-${c}`))
  await shoot(p, 'real-3-picker')
  await p.keyboard.press('Escape')
  await p.click(at('inventory-place-all'))
  await shoot(p, 'real-4-columns')
  await p.click(at('inventory-use-chip-epic'))
  await shoot(p, 'real-5-epic')
}

async function walk(p: Page, steps: readonly ((p: Page) => Promise<void>)[]): Promise<void> {
  for (const step of steps) await step(p)
}

async function main(): Promise<void> {
  buildIfStale()
  const other = process.env.EQ_E2E_INVENTORY
  const log = stageFixture('e2e-copy.log', { inventory: 'Primitive_freeport-Inventory.txt' })
  writeFileSync(join(log.installDir, 'Primitive_freeport-Inventory.txt'), other === undefined ? DUMP : readFileSync(other))
  if (other === undefined) prices(log)
  try {
    const launched = await launchOnFixture(log)
    APP = launched.app
    try {
      const page = await mainWindow(launched.app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      if (await openTab(page)) await walk(page, other === undefined ? [stepLists, stepFilters, stepMarks, stepPrice, stepCurrencies, stepUsedFor, stepDoors] : [tour])
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      await dumpArtifacts(page, failures.length ? 'inventory-tab-FAIL' : 'inventory-tab-pass')
    } finally {
      await launched.close()
      APP = null
    }
  } finally {
    await log.dispose()
  }
  reportRun()
}

void main()

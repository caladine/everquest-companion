/**
 * Headless Electron spec for the Inventory tab's CLEANUP (fork #59; requirements/inventory.md, "Cleanup").
 *
 * What is safe, and why, is pinned without a window in tests/cleanupJudge.test.mts over the same item data. This proves the
 * WIRING: the judge's answers reach the page off a real export, log, classes and collection files; a place, an action, a
 * setting, the search (held or not) and the proof; Keep on every +N, Done and their Undo; the List one press away and the
 * choice remembered; and that opening it never holds the window.
 *
 * Run: `npm run test:e2e -- inventory-cleanup`. `EQ_E2E_SHOTS=<folder>` takes pictures; `EQ_E2E_INVENTORY=<file>` lists
 * another export instead (its pictures and its time to open, no items checked).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const at = (id: string): string => `[data-testid="${id}"]`
const ROW = at('cleanup-row')
const row = (name: string): string => `${ROW}[data-item="${name}"]`

/** Real item names, so the committed item data judges them. */
const DUMP = [
  'Location\tName\tID\tCount\tSlots',
  "Neck\tKlandicar's Talisman +5\t1\t1\t0",
  // the hands and the two Any slots, so the sheet has no place left for the piece in the bags
  'Hands\tGauntlets of Dragon Slaying +5\t12\t1\t0',
  'Any Slot\tOnyx Gauntlets +5\t13\t1\t0',
  'Any Slot\tGloves of Stability +5\t14\t1\t0',
  'General 1\tSpacious Rucksack\t2\t1\t24',
  'General 1-Slot1\tUnicorn Meat\t3\t17\t0',
  'General 1-Slot2\tBlack Iron Medallion +1\t4\t1\t0',
  'General 1-Slot3\tHoly Symbol of Zek\t5\t1\t0',
  'General 1-Slot4\tEfreeti Statuette\t6\t1\t0',
  'General 1-Slot5\tPlatinum Disc\t7\t1\t0',
  'General 1-Slot6\tSpider Silk\t8\t11\t0',
  'General 1-Slot7\tIndicolite Greaves\t9103\t1\t0',
  'General 1-Slot8\tIndicolite Greaves +1\t9103\t1\t0',
  'General 1-Slot9\tIndicolite Gauntlets +2\t9102\t1\t0',
  "General 1-Slot10\tKlandicar's Talisman\t1\t1\t0",
  'General 1-Slot11\tAn Item Nobody Wrote Down\t10\t1\t0',
  'Bank1\tTwice-Woven Silk\t11\t1\t0',
  'Personal-Depot1\tSpider Silk\t8\t40\t0',
  'Hoard 1\tIndicolite Boots\t9101\t1\t0',
  '',
  'KeyRing\tName\tID',
  ''
].join('\r\n')

/** The game's collection tables, as it writes them (caret rows under a `#` header), with one real page's pieces. */
const COLLECTIONS: Record<string, string> = {
  'CollectionBooks.txt': '#ID^TITLE^ACHIEVEMENT_ID^FEATURE_ID^\n1^Classic^^9001^\n',
  'CollectionChapters.txt': '#ID^BOOK_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Armor^1^20001001^\n',
  'CollectionPages.txt': '#ID^CHAPTER_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Indicolite Armor^0^^\n',
  'CollectionItems.txt': '#SLOT_ID^ITEM_ID^SOURCE_GEOMETRY_ID^ITEM_NAME^SLOT_MASK^\n0^9101^0^Indicolite Boots^524288^\n1^9102^0^Indicolite Gauntlets^4096^\n2^9103^0^Indicolite Greaves^262144^\n',
  'CollectionItemPages.txt': '#ID^COLLECTION_ITEM_SLOT_ID^COLLECTION_PAGE_ID^LAYOUT_INDEX^ACHIEVEMENT_ID^\n10^0^1^0^^\n11^1^1^1^^\n12^2^1^2^^\n'
}

let APP: ElectronApplication | null = null

/** A picture of the hidden window (docs/community/agent/WORKFLOW.md, "Screenshots of the hidden app"). */
async function shoot(p: Page, name: string, width = 1280, height = 860): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  try {
    const win = await APP.browserWindow(p)
    const b64 = await win.evaluate(
      async (w, size) => {
        w.setContentSize(size.width, size.height)
        const b = w.getContentBounds()
        const rect = { x: 0, y: 0, width: b.width, height: b.height }
        for (const ms of [300, 300]) {
          w.webContents.invalidate()
          await w.webContents.capturePage(rect, { stayHidden: true })
          await new Promise((r) => setTimeout(r, ms))
        }
        w.webContents.invalidate()
        return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
      },
      { width, height }
    )
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

const text = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).catch(() => '')
const attr = (p: Page, sel: string, name: string): Promise<string | null> => p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)
const appears = (p: Page, sel: string, ms = 15_000): Promise<boolean> => p.waitForSelector(sel, { timeout: ms }).then(() => true, () => false)
/** What a row answers: "safe either: Only trivial recipes". */
const answer = async (p: Page, name: string): Promise<string> => `${String(await attr(p, row(name), 'data-group'))} ${String(await attr(p, row(name), 'data-act'))}: ${await text(p, `${row(name)} ${at('cleanup-why')}`)}`
const answers = async (p: Page, name: string, want: string): Promise<boolean> => {
  const got = await settle(() => answer(p, name), (a) => a === want, { timeoutMs: 10_000 })
  return check(`${name}: ${want}`, got === want, got)
}

/** Press a row's own line (an open proof under it is for reading, not for closing). */
const press = (p: Page, name: string): Promise<void> => p.click(`${row(name)} ${at('cleanup-why')}`)

/** Where the List / Cleanup switch is, and how far after the page's title. */
const toggleAt = (p: Page): Promise<{ x: number; y: number; gap: number }> =>
  p.evaluate(() => {
    const box = document.querySelector('[data-testid="inventory-mode"]')?.getBoundingClientRect()
    const title = [...document.querySelectorAll('h1')].find((h) => h.textContent === 'Inventory')?.getBoundingClientRect()
    return { x: box?.left ?? -1, y: box?.top ?? -1, gap: (box?.left ?? -1) - (title?.right ?? 0) }
  })

async function openCleanup(p: Page): Promise<boolean> {
  if (!check('the app lands on the nav', await appears(p, at('nav-inventory'), 60_000))) return false
  await p.click(at('nav-inventory'), { timeout: 30_000 })
  if (!check('the tab opens on the List', await appears(p, at('inventory-view'), 30_000))) return false
  const list = await toggleAt(p)
  await shoot(p, '0-list')
  await p.click(at('inventory-mode-cleanup'))
  const open = check('Cleanup is one press away and answers', await appears(p, at('cleanup-headline'), 60_000))
  const cleanup = await toggleAt(p)
  check('List / Cleanup sits right after the title, in the same place in both', list.gap > 0 && list.gap < 40 && Math.abs(list.x - cleanup.x) <= 1 && Math.abs(list.y - cleanup.y) <= 1, JSON.stringify({ list, cleanup }))
  return open
}

async function stepSafe(p: Page): Promise<void> {
  const safe = await settle(() => attr(p, at('cleanup-headline'), 'data-safe'), (n) => n === '3', { timeoutMs: 30_000 })
  check('it opens on the bags, with what is safe there counted', safe === '3', await text(p, at('cleanup-headline')))
  await answers(p, 'Unicorn Meat', 'safe either: Only trivial recipes')
  await answers(p, 'Black Iron Medallion +1', "safe either: Beaten by Klandicar's Talisman +5")
  await answers(p, 'Holy Symbol of Zek', 'safe either: Not your class')
  await answers(p, "Klandicar's Talisman", 'free upgrade: 1 spare for your +5')
  await answers(p, 'Indicolite Greaves', 'free combine: 2 copies, then collect')
  check('no safe item is in the bank list before it is asked for', (await countOf(p, row('Twice-Woven Silk'))) === 0)
  check("the export's age and the app's Refresh are shown", (await appears(p, at('cleanup-outputfile'))) && /looted since/.test(await text(p, at('cleanup-since'))), await text(p, at('cleanup-export')))
  await shoot(p, '1-opened')
  await press(p, 'Unicorn Meat')
  const proof = await text(p, `${row('Unicorn Meat')} ${at('cleanup-proof')}`)
  check('a press opens the proof', /Tradeskills ✓ Baking: .*all trivial by 75, you 163/.test(proof), proof)
  await press(p, 'Black Iron Medallion +1')
  await shoot(p, '2-proof')
  await press(p, 'Unicorn Meat')
  await press(p, 'Black Iron Medallion +1')
}

async function stepCheckFirst(p: Page): Promise<void> {
  for (const id of ['raid', 'level', 'piece', 'page']) {
    if (await appears(p, at(`cleanup-check-fold-${id}`), 5_000)) await p.click(at(`cleanup-check-fold-${id}`))
  }
  await answers(p, 'Efreeti Statuette', 'check check: Raid drop')
  await answers(p, 'Indicolite Gauntlets +2', 'free combine: Into the one in your collection')
  await answers(p, 'An Item Nobody Wrote Down', 'check check: Not known to the app')
  await press(p, 'Indicolite Gauntlets +2')
  await shoot(p, '3-check-first', 1280, 1100)
  await press(p, 'Indicolite Gauntlets +2')
}

async function stepPlaces(p: Page): Promise<void> {
  await p.click(at('cleanup-place-hoard'))
  await answers(p, 'Indicolite Boots', 'free collect: Not in your collection')
  await press(p, 'Indicolite Boots')
  await shoot(p, '4-collections')
  await p.click(at('cleanup-place-all'))
  await answers(p, 'Indicolite Boots', "free collect: Dragon's Hoard. Not in your collection")
  await shoot(p, '5-all', 1280, 1100)
  await p.click(at('cleanup-place-bags'))
}

/** Keep is on the item, every +N; Done lasts to the next export; both take back. */
async function stepKeepDone(p: Page): Promise<void> {
  await p.click(`${row('Black Iron Medallion +1')} ${at('cleanup-keep')}`)
  check('Keep says so and can be undone', (await text(p, at('cleanup-toast'))).startsWith('Black Iron Medallion is kept'), await text(p, at('cleanup-toast')))
  const left = await settle(() => attr(p, at('cleanup-headline'), 'data-safe'), (n) => n === '2', { timeoutMs: 10_000 })
  check('a kept item is not safe any more', left === '2', String(left))
  await p.click(at('cleanup-undo'))
  await answers(p, 'Black Iron Medallion +1', "safe either: Beaten by Klandicar's Talisman +5")
  await p.click(`${row('Unicorn Meat')} ${at('cleanup-done')}`)
  const progress = await settle(() => text(p, at('cleanup-progress')), (t) => t === '1 of 3 done', { timeoutMs: 10_000 })
  check('Done takes it off the list and counts', progress === '1 of 3 done' && (await countOf(p, at('cleanup-group-done'))) === 1, progress)
  await p.click(at('cleanup-undo'))
  await answers(p, 'Unicorn Meat', 'safe either: Only trivial recipes')
}

async function stepSearch(p: Page): Promise<void> {
  await p.fill(at('cleanup-search'), 'silk')
  await answers(p, 'Twice-Woven Silk', 'safe either: Bank. Not your class')
  const other = await settle(() => text(p, `${row('Silk Cord')} ${at('cleanup-why')}`), (t) => t !== '', { timeoutMs: 15_000 })
  check('it answers for an item that is not held', other.startsWith('Not held. '), other)
  await shoot(p, '6-search')
  await p.click(at('cleanup-search-clear'))
}

async function stepSettings(p: Page): Promise<void> {
  await p.click(at('cleanup-settings-button'))
  check('Settings opens', await appears(p, at('cleanup-settings')))
  await shoot(p, '7-settings')
  await p.click(at('cleanup-keep-trade'))
  const left = await settle(() => attr(p, at('cleanup-headline'), 'data-safe'), (n) => n === '2', { timeoutMs: 10_000 })
  check('Always keep Tradeskill items takes Unicorn Meat off Safe', left === '2' && (await countOf(p, `${at('cleanup-group-safe')} ${row('Unicorn Meat')}`)) === 0, String(left))
  await p.click(at('cleanup-kind-gear'))
  await p.click(at('cleanup-settings-button'))
  check('Show only stays in sight with Settings shut', (await text(p, at('cleanup-kind-on'))) === 'Only Gear', await text(p, at('cleanup-kind-on')))
  await p.click(at('cleanup-kind-on'))
}

async function stepRemembered(p: Page): Promise<void> {
  await p.reload()
  await appears(p, at('nav-inventory'), 60_000)
  await p.click(at('nav-inventory'))
  check('the tab opens on Cleanup again', await appears(p, at('cleanup-headline'), 60_000))
  const left = await settle(() => attr(p, at('cleanup-headline'), 'data-safe'), (n) => n === '2', { timeoutMs: 30_000 })
  check('with the settings kept', left === '2', String(left))
  await p.click(at('inventory-mode-list'))
  check('and the List is one press away', await appears(p, at('inventory-table')))
}

/** The longest the window stood still while Cleanup opened, and how long until it answered, on the page's own clock. */
async function timeToOpen(p: Page): Promise<void> {
  await p.click(at('nav-inventory'), { timeout: 60_000 })
  await appears(p, at('inventory-table'), 60_000)
  await p.waitForTimeout(4_000)
  await p.evaluate(() => {
    const w = window as unknown as { __long: number[]; __open: number }
    w.__long = []
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] })
    const from = performance.now()
    new MutationObserver((_seen, watch) => {
      if (document.querySelector('[data-testid="cleanup-headline"]') === null) return
      watch.disconnect()
      w.__open = Math.round(performance.now() - from)
    }).observe(document.body, { childList: true, subtree: true })
    document.querySelector<HTMLElement>('[data-testid="inventory-mode-cleanup"]')?.click()
  })
  const ok = await appears(p, at('cleanup-headline'), 120_000)
  await p.waitForTimeout(1_000)
  const { open, long } = await p.evaluate(() => {
    const w = window as unknown as { __long: number[]; __open: number }
    return { open: w.__open, long: w.__long }
  })
  console.log(`CLEANUP OPENED in ${String(open)} ms; tasks over 50 ms: ${long.join(', ')}`)
  check('Cleanup answers on this export', ok)
}

async function tour(p: Page): Promise<void> {
  await timeToOpen(p)
  await shoot(p, 'big-1-opened', 1280, 1100)
  await p.click(at('cleanup-place-all'))
  await shoot(p, 'big-2-all', 1280, 1600)
  await shoot(p, 'big-3-narrow', 900, 700)
  await p.click(at('cleanup-settings-button'))
  await shoot(p, 'big-4-settings', 1280, 1100)
}

async function walk(p: Page): Promise<void> {
  if (!(await openCleanup(p))) return
  for (const step of [stepSafe, stepCheckFirst, stepPlaces, stepKeepDone, stepSearch, stepSettings, stepRemembered]) await step(p)
}

function stageLog(): FixtureLog {
  const log = stageFixture('e2e-copy.log', { inventory: 'Primitive_freeport-Inventory.txt' })
  const other = process.env.EQ_E2E_INVENTORY
  writeFileSync(join(log.installDir, 'Primitive_freeport-Inventory.txt'), other === undefined ? DUMP : readFileSync(other))
  mkdirSync(join(log.installDir, 'Resources'), { recursive: true })
  for (const [name, body] of Object.entries(COLLECTIONS)) writeFileSync(join(log.installDir, 'Resources', name), body)
  log.appendAt(new Date(Date.now() - 3_600_000), 'You have become better at Baking! (163)', '[55 WAR/MNK/CLR] Primitive (Dark Elf)  ZONE: East Freeport (freportn)')
  // after the export: a piece Auto-collect filed, and a plain loot
  log.appendAt(new Date(Date.now() + 1_000), "You looted an Indicolite Gauntlets from a frost giant's corpse and stored it in your collections", '--You have looted a Bone Chips from a skeleton\'s corpse.--')
  return log
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageLog()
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
      await (process.env.EQ_E2E_INVENTORY === undefined ? walk(page) : tour(page))
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      await dumpArtifacts(page, failures.length ? 'inventory-cleanup-FAIL' : 'inventory-cleanup-pass')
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

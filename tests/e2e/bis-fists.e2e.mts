/**
 * THE WEAPON WORN IN HANDS ON THE BEST IN SLOT TAB (owner, 2026-12-28/29: "hover here doesn't seem to realize and compare
 * against the celesital fist gloves"; "now the app is recommending no +11 wu in main hand when i have CF +7, that makes no
 * sense"). The numbers are unit-tested (tests/bisHandsWeapon.test.mts, tests/bisWornBetter.test.mts); what only a window can
 * prove is that the export's worn ranks reach the cards and their hovers:
 *
 *   1. at +7 the hands are left empty, each card says what swings there, both ratios with their ranks and that the worn
 *      weapon is better today; the hover's Best is the fists' ratio, never 0;
 *   2. the HANDS card and its hover show the fists' DMG, delay and ratio;
 *   3. Keep higher ranks puts the worn weapons back in both hands, and off again takes them out;
 *   4. with a hand worn bare, a Next best weapon is compared with the fists swinging there;
 *   5. no word breaks at 900 px.
 *
 * Runs on the committed inventory dump with its hands rewritten: Celestial Fists +7, Wu's Fist of Mastery +11 (amplified) and +10.
 *
 * Run: `npm run test:e2e -- bis-fists`. Set `EQ_E2E_SHOTS=<folder>` for pictures.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { resizeContent } from './bisPackedSteps.mjs'

const DUMP = 'Primitive_freeport-Inventory.txt'
const VIEW = '[data-testid="bis-view"]'
const COMPARE = '[data-testid="bis-compare"]'
const KEEP = '[data-testid="bis-keep-rank"] input'
const card = (cell: string): string => `[data-testid="bis-cell"][data-cell="${cell}"]`

let APP: ElectronApplication | null = null

async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  const win = await APP.browserWindow(page)
  const b64 = await win.evaluate(async (w) => {
    const b = w.getContentBounds()
    const rect = { x: 0, y: 0, width: b.width, height: b.height }
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 300))
    await w.webContents.capturePage(rect, { stayHidden: true })
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 300))
    return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
  })
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
}

/** The staged export with the fists worn in Hands and the given weapons in the hands. */
function wearFists(installDir: string, secondary: string): void {
  const at = join(installDir, DUMP)
  const was = readFileSync(at, 'utf8')
  const now = was
    .replace(/^Hands\t.*$/m, 'Hands\tCelestial Fists +7\t10652\t1\t10')
    .replace(/^Primary\t.*$/m, "Primary\tWu's Fist of Mastery +11\t27715\t1\t10")
    .replace(/^Primary-Slot10\t.*$/m, "Primary-Slot10\tEmpty\t0\t0\t0\r\nPrimary-Slot11\tWu's Fist of Mastery (Exaltation)\t27715\t1\t10")
    .replace(/^Secondary\t.*$/m, `Secondary\t${secondary}`)
  if (now === was) throw new Error('e2e: the inventory fixture has no hands to rewrite')
  writeFileSync(at, now)
}

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

/** Best in slot for a monk trio, the slider at +7, Owned only on. */
async function openTab(page: Page): Promise<boolean> {
  await page.waitForSelector('[data-testid="nav-gear"]', { timeout: 60_000 })
  await page.evaluate(() => {
    localStorage.setItem('eq.gear.classes', JSON.stringify({ '*': ['WAR', 'MNK', 'SHM'] }))
    localStorage.setItem('eq.gear.upgrade', JSON.stringify({ full: 7, fraction: 0 }))
  })
  await page.reload()
  await page.waitForSelector('[data-testid="nav-gear"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-gear"]', { timeout: 15_000 })
  await page.click('[data-testid="tab-bis"]', { timeout: 30_000 })
  await page.waitForSelector(card('PRIMARY'), { timeout: 60_000 })
  await page.click('[data-testid="bis-owned"]', { timeout: 15_000 })
  return (await settle(() => textOf(page, `${card('HANDS')} [data-testid="bis-cell-item"]`), (t) => t.includes('Celestial Fists'), { timeoutMs: 30_000 })).includes('Celestial Fists')
}

/** Hovers `sel` and answers the open compare's text once it holds `holds`. */
async function hover(page: Page, sel: string, holds: string): Promise<string> {
  await page.mouse.move(5, 5)
  await settle(() => countOf(page, COMPARE), (n) => n === 0, { timeoutMs: 10_000 })
  await page.locator(sel).scrollIntoViewIfNeeded()
  await page.locator(sel).hover({ position: { x: 12, y: 8 } })
  return settle(() => textOf(page, COMPARE), (t) => t.includes(holds), { timeoutMs: 10_000 })
}

const HAND_CARDS = [
  { cell: 'PRIMARY', worn: 11, today: '1.64' },
  { cell: 'SECONDARY', worn: 10, today: '1.45' }
] as const

async function stepEmptyHands(page: Page): Promise<void> {
  for (const { cell, worn, today } of HAND_CARDS) {
    const said = await settle(() => textOf(page, card(cell)), (t) => t.includes('swings here'), { timeoutMs: 20_000 })
    check(`${cell} says what swings in the empty hand`, said.includes('Celestial Fists (Hands) swings here: DMG 37, delay 26, ratio 1.42.'), said)
    check('…and why, with both ratios and their ranks', said.includes(`Celestial Fists +7 ratio 1.42, Wu's Fist of Mastery +7 ratio 1.23. Your +${String(worn)} is ${today}: turn on Keep higher ranks to count it.`), said)
    const text = await hover(page, card(cell), 'Best:')
    const row = await page.evaluate((q) => [...(document.querySelector(q)?.querySelectorAll('td, th') ?? [])].map((e) => e.textContent ?? ''), `${COMPARE} tr[data-chip="RATIO_1H"]`)
    check('…its hover compares with the fists, not with nothing', text.includes('Best: Celestial Fists (Hands)') && row.some((t) => t.includes('own 1.42')) && row.some((t) => t.includes('own 1.23')), `${row.join(' | ')} / ${text}`)
    await shoot(page, `1-${cell.toLowerCase()}-hover`)
  }
}

async function stepHands(page: Page): Promise<void> {
  const SAID = 'Swings in an empty hand: DMG 37, delay 26, ratio 1.42'
  check('the HANDS card shows the fists as a weapon', (await textOf(page, `${card('HANDS')} [data-testid="bis-hands-weapon"]`)) === SAID)
  check('…and so does its hover', (await hover(page, card('HANDS'), SAID)).includes(SAID))
  await shoot(page, '2-hands-hover')
}

async function stepKeepRanks(page: Page): Promise<void> {
  const pick = (cell: string): Promise<string> => textOf(page, `${card(cell)} [data-testid="bis-cell-item"]`)
  await page.locator(KEEP).click({ timeout: 15_000 })
  for (const { cell } of HAND_CARDS) {
    const said = await settle(() => pick(cell), (t) => t.includes("Wu's Fist"), { timeoutMs: 20_000 })
    check(`Keep higher ranks: ${cell} holds the worn Wu's Fist`, said.includes("Wu's Fist of Mastery"), said)
  }
  await page.mouse.move(5, 5)
  await page.locator(card('PRIMARY')).scrollIntoViewIfNeeded()
  await shoot(page, '3-keep-higher-ranks')
  await page.locator(KEEP).click({ timeout: 15_000 })
  check('…and off again leaves the hand empty', (await settle(() => pick('PRIMARY'), (t) => t === '', { timeoutMs: 20_000 })) === '')
}

async function stepNarrow(page: Page): Promise<void> {
  if (APP === null) return
  await page.mouse.move(5, 5)
  await resizeContent(APP, page, 900)
  await expectNoBrokenWords(page, VIEW, 'Best in slot with empty hands at 900 px')
  await page.locator(card('PRIMARY')).scrollIntoViewIfNeeded()
  await shoot(page, '4-narrow')
}

async function stepBareHand(page: Page): Promise<void> {
  const cell = card('SECONDARY')
  await page.locator(cell).scrollIntoViewIfNeeded()
  await page.locator(cell).click({ position: { x: 12, y: 8 } })
  await settle(() => countOf(page, `${cell} [data-testid="bis-next-row"]`), (n) => n > 0, { timeoutMs: 15_000 })
  const at = await page.evaluate((q) => [...document.querySelectorAll(q)].findIndex((r) => r.querySelector('[data-testid="bis-next-ratio"]') !== null), `${cell} [data-testid="bis-next-row"]`)
  if (!check('a weapon is listed for the bare hand', at >= 0)) return
  await page.locator(`${cell} [data-testid="bis-next-row"]`).nth(at).locator('[data-testid="bis-next-name-text"]').hover()
  const text = await settle(() => textOf(page, COMPARE), (t) => t.includes('Next best:'), { timeoutMs: 10_000 })
  check('its Worn side is the fists the bare hand swings', text.includes('Worn: Celestial Fists +7 (Hands)') && text.includes('own 1.42'), text)
  await shoot(page, '5-bare-hand-next-best')
}

async function run(name: string, secondary: string, steps: (page: Page) => Promise<void>): Promise<void> {
  const userData = makeUserData()
  const log = stageFixture('e2e-planner.log', { inventory: DUMP })
  wearFists(log.installDir, secondary)
  try {
    const app = await launchOnFixture(log, { userData })
    APP = app.app
    try {
      const page = await mainWindow(app.app)
      if (check(`${name}: Best in slot opens with the fists in HANDS`, await openTab(page))) await steps(page)
      if (failures.length) await dumpArtifacts(page, `${name}-FAIL`)
    } finally {
      await app.close()
    }
  } finally {
    await removeUserData(userData)
    await log.dispose()
  }
}

async function main(): Promise<void> {
  buildIfStale()
  await run('bis-fists', "Wu's Fist of Mastery +10\t27715\t1\t10", async (page) => {
    await stepEmptyHands(page)
    await stepHands(page)
    await stepKeepRanks(page)
    await stepNarrow(page)
  })
  await run('bis-fists-bare', 'Empty\t0\t0\t0', stepBareHand)
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})

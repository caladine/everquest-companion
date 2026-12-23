/**
 * THE ITEM CARD'S DONOR BOX SAYS WHAT A DONOR IS WORTH (owner, 2026-12-23, on the wiki's donor panel; requirements/
 * expansions-era.md), in a hidden window. The numbers are unit-tested (tests/donorPick.test.mts); what only the window
 * proves, on Blood's Unity at an amplified +11:
 *
 *   1. Best damage picks a donor, and the DMG and every other change read against the item's own exaltation;
 *   2. the opened list says each donor's DMG, and offers none that is not out yet or that no race can use;
 *   3. a donor not out yet is still found by name, marked;
 *   4. Use own goes back; nothing sticks out of the card sideways.
 *
 * Run: `npm run test:e2e -- item-donor`. EQ_E2E_SHOTS=<dir> keeps pictures.
 */
import { appendFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, stamp } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const ITEM = "Blood's Unity"
const DONOR_INPUT = 'input[aria-label="Amplification donor"]'

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => (document.querySelector<HTMLElement>(s)?.innerText ?? '').replace(/\s+/g, ' ').trim(), sel)
const textsOf = (page: Page, sel: string): Promise<string[]> => page.evaluate((s) => [...document.querySelectorAll<HTMLElement>(s)].map((el) => el.innerText.replace(/\s+/g, ' ').trim()), sel)

/** The slider to +11 and its Amplified box ticked. */
async function amplify(page: Page): Promise<void> {
  await page.locator(`${id('item-tier-slider')} input`).focus()
  await page.keyboard.press('End')
  const box = page.locator(`${id('item-amplified')} input, input${id('item-amplified')}`).first()
  await box.click({ timeout: 15_000 })
  await page.waitForSelector(DONOR_INPUT, { timeout: 15_000 })
}

async function best(page: Page): Promise<void> {
  await page.click(id('item-donor-best'), { timeout: 20_000 })
  const damage = await settle(() => textOf(page, id('item-donor-damage')), (t) => t.includes('vs its own'), { timeoutMs: 10_000 })
  const m = /^(\d+) → (\d+) DMG, \+(\d+) \(\+\d+%\) vs its own$/.exec(damage)
  check('Best damage says the DMG before and after, against its own', m !== null && Number(m[2]) - Number(m[1]) === Number(m[3]), damage)
  check('…and every other change', (await textOf(page, id('item-donor-changes'))).startsWith('Also vs its own: '), await textOf(page, id('item-donor-changes')))
  check('…the item window reads the same DMG', m !== null && (await textOf(page, id('loot-detail'))).includes(m[2]))
  check('…and the button is gone once its pick is in', (await countOf(page, id('item-donor-best'))) === 0)
}

async function list(page: Page): Promise<void> {
  await page.click(DONOR_INPUT)
  const rows = await settle(() => textsOf(page, 'li[data-donor-fit]'), (r) => r.length > 5, { timeoutMs: 10_000 })
  check('the list opens on the item itself', rows[0].startsWith(ITEM) && rows[0].includes('same as its own'), rows[0])
  check("each weapon says the item's DMG with it", rows.slice(1).every((r) => /\d+ DMG, (same as|[+−]\d+ vs) its own/.test(r)), rows.slice(1, 4).join(' | '))
  check('nothing not out yet, or that no race can use, is suggested', !rows.some((r) => r.includes('Not out yet') || r.startsWith('Coldain Crossbow')))
}

/** Velious' Serrated Dragon Tooth: marked while Velious is not out. */
async function notOut(page: Page): Promise<void> {
  await page.fill(DONOR_INPUT, 'Serrated Dragon Tooth')
  const rows = await settle(() => textsOf(page, 'li[data-donor-fit]'), (r) => r.length === 1, { timeoutMs: 10_000 })
  check('typed, a donor not out yet is found and says so', rows.length === 1 && rows[0].includes('Not out yet'), rows.join(' | '))
  await page.keyboard.press('Escape')
}

async function own(page: Page): Promise<void> {
  await page.click(id('item-donor-own'))
  await settle(() => countOf(page, id('item-donor-damage')), (n) => n === 0, { timeoutMs: 10_000 })
  check('Use own clears the donor and its lines', (await countOf(page, id('item-donor-damage'))) === 0 && (await countOf(page, id('item-donor-best'))) === 1)
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  appendFileSync(log.logPath, `${stamp(new Date())} --You have looted a ${ITEM} from Lord Rikantus Everling corpse.--\n`)
  const run = await launchOnFixture(log)
  try {
    const page = await mainWindow(run.app)
    await resizeMainWindow(run.app, page, { width: 1280, height: 1000 })
    await page.waitForSelector(id('nav-loot'), { timeout: 60_000 })
    await page.click(id('nav-loot'))
    await page.locator(id('loot-item-name'), { hasText: ITEM }).first().click({ timeout: 30_000 })
    await page.waitForSelector(id('loot-detail'), { timeout: 20_000 })
    await amplify(page)
    await shootWindow(run.app, page, 'donor-1-own')
    await best(page)
    await shootWindow(run.app, page, 'donor-2-best')
    const wide = await page.evaluate((s) => {
      const el = document.querySelector(s)
      return el === null ? -1 : el.scrollWidth - el.clientWidth
    }, id('item-detail-upgrade'))
    check('nothing sticks out of the card sideways', wide === 0, String(wide))
    await list(page)
    await shootWindow(run.app, page, 'donor-3-list')
    await notOut(page)
    await own(page)
    if (failures.length) await dumpArtifacts(page, 'item-donor-FAIL')
  } finally {
    await run.close()
    await log.dispose()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})

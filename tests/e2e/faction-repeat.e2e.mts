/**
 * Headless Electron integration test for THE REPEATABLE TURN-IN AS THE RECOMMENDED WAY UP (owner, 2026-12-05, on
 * the Factions tab's Dismal Rage row: "why do we not show this as the recommended and REPEATABLE option for getting
 * dismal faction up?").
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): with the committed faction dump (Dismal Rage at 0 points) and an
 * inventory export holding 1,687 Bone Chips, the Factions tab's opened Dismal Rage row lists Assist the Great Xelha
 * first, wearing the Repeatable chip, its turn-in "4 x Bone Chips (have 1687)" and the count "you can do 421 now =
 * +2105" with the Knights of Truth cost; The Torrid Corruptor's Factions panel puts "Raise it:" under its unmet
 * Dismal Rage Kindly need, naming Xelha with "~100 to Kindly"; and a click there opens Xelha's quest page. Which
 * pages repeat, the ranking and the count are unit-tested (tests/questRepeat.test.mts, factionRepeatRank.test.mts).
 *
 * THE FACTION PLANNER (Malkil's idea, owner 2026-12-07), wiring only: the opened row's "Best ways" tab names Xelha;
 * a click on it opens the planner page over the list (crumbs, the turn-in card with a count, the Quests tab's own
 * quest page for Xelha below it), and its Back returns to the list with Dismal Rage still open. Its two pickers say
 * "Raise Dismal Rage by Assist the Great Xelha", and a mob picked from the second one (owner, 2026-12-07: "change the
 * faction, quest/mob from the 2 drop downs") swaps the crumb, the card (a Kill planner) and the page below (no quest
 * page). The list's order, the pickers' options and the card's numbers are unit-tested (tests/factionPlanner.test.mts).
 *
 * Run: `npm run test:e2e -- faction-repeat`. Set `EQ_E2E_SHOTS=<folder>` for screenshots; nothing asserts on them.
 */
import { appendFileSync, copyFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { NODE, openQuest, shoot } from './questsSteps.mjs'

const XELHA = 'Assist the Great Xelha'
const TORRID = 'The Torrid Corruptor'
const SEARCH = 'input[data-testid="factions-search"]'
const RAISE_LIST = '[data-testid="factions-raise-section-quests"] [data-testid="factions-work"]'

/** The committed faction dump as Primitive's (Dismal Rage 0 points: Indifferent, short of Kindly), plus a Truespirit
 *  row at 1,000 of 2,000 (the dump has none; its ID is a placeholder, rows join by name) for the Marl Kastane loop. */
function stageFactionDump(log: FixtureLog): void {
  const at = join(log.installDir, 'Primitive_freeport-WAR-Factions.txt')
  copyFileSync(join(import.meta.dirname, '..', 'fixtures', 'Drywrought_oggok-WAR-Factions.txt'), at)
  appendFileSync(at, '99001\tTruespirit\t1000\t1000\r\n')
  const now = new Date()
  utimesSync(at, now, now)
}

/** An `/outputfile inventory` export holding 1,687 Bone Chips in two stacks, stamped now. */
function stageInventory(log: FixtureLog): void {
  const rows = ['Location\tName\tID\tCount\tSlots', 'General1\tBag\t17005\t1\t10', 'General1-Slot1\tBone Chips\t13073\t1000\t0', 'General1-Slot2\tBone Chips\t13073\t687\t0']
  const at = join(log.installDir, 'Primitive_freeport-Inventory.txt')
  writeFileSync(at, `${rows.join('\r\n')}\r\n`)
  const now = new Date()
  utimesSync(at, now, now)
}

/** The opened row's raising quest lines, in order: page, chip, turn-in words, the count line. */
const questLines = (page: Page): Promise<{ page: string; chip: boolean; items: string; count: string }[]> =>
  page.evaluate(
    (list) =>
      [...document.querySelectorAll(`${list} [data-testid="factions-quest"]`)].map((q) => ({
        page: q.getAttribute('data-page') ?? '',
        chip: q.querySelector('[data-testid="factions-repeatable"]') !== null,
        items: q.querySelector('[data-testid="factions-quest-items"]')?.textContent ?? '',
        count: q.querySelector('[data-testid="factions-repeat-plan"]')?.textContent ?? ''
      })),
    RAISE_LIST
  )

type QuestLine = Awaited<ReturnType<typeof questLines>>[number]

/** What the first line and the list must say. */
function checkDismalLines(lines: readonly QuestLine[]): void {
  const first: QuestLine | undefined = lines[0]
  const items = first?.items ?? ''
  const count = first?.count ?? ''
  check('Assist the Great Xelha is the first way up, wearing the Repeatable chip', first?.page === XELHA && first.chip, JSON.stringify(lines.slice(0, 3)))
  check('its turn-in is the Bone Chips hand-in, with the count held', items.includes('4 x') && items.includes('Bone Chips') && items.includes('have 1687'), items)
  check('the count line: 421 turn-ins now, +2105, and the Knights of Truth cost', /\+5 each · you can do 421 now = \+2105/.test(count) && count.includes('−421 Knights of Truth'), count)
  const torrid = lines.findIndex((l) => l.page === TORRID)
  check('The Torrid Corruptor (+100, one time) sits below it', torrid > 0, String(torrid))
}

/** The Factions tab's row for a faction, searched, by its test id; null when it never shows. */
async function factionRow(page: Page, name: string): Promise<string | null> {
  await page.fill(SEARCH, name)
  return settle(
    () =>
      page.evaluate((n) => {
        for (const r of document.querySelectorAll('[data-testid^="factions-row-"]')) {
          if ((r.querySelector('td span')?.textContent?.trim().toLowerCase() ?? '') === n) return r.getAttribute('data-testid')
        }
        return null
      }, name.toLowerCase()),
    (x) => x !== null,
    { timeoutMs: 30_000 }
  )
}

async function stepFactionsTab(page: Page): Promise<void> {
  await page.click('[data-testid="nav-factions"]', { timeout: 30_000 })
  await page.waitForSelector(SEARCH, { timeout: 60_000 })
  const id = await factionRow(page, 'Dismal Rage')
  if (!check('Dismal Rage is on the table', id !== null)) return
  await page.click(`[data-testid="${id ?? ''}"]`)
  await page.click('[data-testid="factions-raise-quests"]', { timeout: 30_000 })
  checkDismalLines(await settle(() => questLines(page), (l) => l.length > 0 && l[0].count !== '', { timeoutMs: 60_000 }))
  await page.mouse.move(0, 0)
  // the table's header is sticky: bring Xelha's line to the middle and take the window
  await page.evaluate((list) => document.querySelector(`${list} [data-testid="factions-quest"]`)?.scrollIntoView({ block: 'center' }), RAISE_LIST)
  await shoot(page, 'factions-dismal-rage')
  await stepPlanner(page, id ?? '')
  await stepTruespirit(page)
  await page.fill(SEARCH, '')
}

const WAY_XELHA = `[data-testid="factions-ways"] [data-testid="factions-way"][data-page="${XELHA}"]`

/** The Ways list names Xelha; its name opens the planner; Back returns to the list with the row still open. */
async function stepPlanner(page: Page, rowId: string): Promise<void> {
  // the Best ways tab (the switch's first; owner 2026-12-07); Dismal Rage has kills with fewer repeats than Xelha's 400:
  // the best 10 may not reach it, so show them all
  await page.click('[data-testid="factions-raise-best"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="factions-ways-table"]', { timeout: 30_000 })
  if ((await page.$('[data-testid="factions-ways-all"]')) !== null) await page.click('[data-testid="factions-ways-all"]')
  const listed = await settle(() => page.evaluate((sel) => document.querySelector(sel) !== null, WAY_XELHA), (x) => x, { timeoutMs: 30_000 })
  if (!check("the opened row's Best ways list names Assist the Great Xelha", listed)) return
  await page.click(`${WAY_XELHA} [role="button"]`)
  const planner = await settle(
    () =>
      page.evaluate(() => ({
        crumb: document.querySelector('[data-testid="planner-crumb-name"]')?.textContent ?? '',
        count: document.querySelector('[data-testid="planner-count"]')?.textContent ?? '',
        quest: document.querySelector('[data-testid="quest-page-host"] [data-testid="quests-page"]')?.getAttribute('data-page') ?? '',
        listShown: (document.querySelector('[data-testid="factions-list"]') as HTMLElement | null)?.offsetParent !== null
      })),
    (x) => x.quest !== '' && x.count !== '',
    { timeoutMs: 30_000 }
  )
  check('a click on it opens the Faction Planner for Xelha, over the list', planner.crumb === XELHA && !planner.listShown, JSON.stringify(planner))
  check("the planner card counts turn-ins, and below it is the Quests tab's quest page for Xelha", /^[\d,]+$/.test(planner.count) && planner.quest === XELHA, JSON.stringify(planner))
  await stepPlannerRung(page, 'kindly', '100')
  await page.mouse.move(0, 0)
  await shoot(page, 'faction-planner-xelha', '[data-testid="planner-page"]')
  await stepPlannerSwitch(page)
  await page.click('[data-testid="planner-back"]')
  const back = await settle(
    () => page.evaluate((id) => ({ gone: document.querySelector('[data-testid="planner-page"]') === null, open: document.querySelector(`[data-testid="${id}"]`)?.getAttribute('data-open') ?? '' }), rowId),
    (x) => x.gone,
    { timeoutMs: 15_000 }
  )
  check('Back returns to the Factions list with Dismal Rage still open', back.gone && back.open === 'true', JSON.stringify(back))
}

/** Queue item 8: a rung button sets the count to the turn-ins to that rung (Dismal Rage 0 → Kindly 500 at +5: 100). */
async function stepPlannerRung(page: Page, rung: string, want: string): Promise<void> {
  const rungs = await page.evaluate(() => [...document.querySelectorAll('[data-testid="planner-torung"]')].map((b) => b.getAttribute('data-rung') ?? ''))
  if (!check(`the planner card offers a button per rung left below the max, ${rung} among them`, rungs.includes(rung), JSON.stringify(rungs))) return
  await page.click(`[data-testid="planner-torung"][data-rung="${rung}"]`)
  const count = await settle(() => page.evaluate(() => document.querySelector('[data-testid="planner-count"]')?.textContent ?? ''), (c) => c === want, { timeoutMs: 10_000 })
  check(`"To ${rung}" sets the count to ${want}`, count === want, count)
}

const WAY_MARL = '[data-testid="factions-ways"] [data-testid="factions-way"][data-page="Shadow Knight Epic Quest"]'

/** Queue item 8's example: Truespirit's Best ways list names the Marl Kastane loop as a player report, 200 to max at +5,
 *  and its planner counts 200 Notes to Marl, 20 to Ally. */
async function stepTruespirit(page: Page): Promise<void> {
  const id = await factionRow(page, 'Truespirit')
  if (!check('Truespirit is on the table', id !== null)) return
  await page.click(`[data-testid="${id ?? ''}"]`)
  await page.click('[data-testid="factions-raise-best"]', { timeout: 30_000 })
  const way = await settle(
    () =>
      page.evaluate((sel) => {
        const w = document.querySelector(sel)
        return w === null ? null : { reported: w.querySelector('[data-testid="factions-reported"]') !== null, repeats: w.querySelector('[data-testid="factions-way-repeats"]')?.textContent ?? '' }
      }, WAY_MARL),
    (x) => x !== null,
    { timeoutMs: 30_000 }
  )
  check('Truespirit\'s Best ways names the Marl Kastane loop, marked a player report, 200 to max', way?.reported === true && way.repeats.includes('200'), JSON.stringify(way))
  await page.mouse.move(0, 0)
  await shoot(page, 'factions-truespirit-ways', '[data-testid="factions-ways"]')
  await page.click(`${WAY_MARL} [role="button"]`)
  const card = await settle(
    () => page.evaluate(() => ({ count: document.querySelector('[data-testid="planner-count"]')?.textContent ?? '', note: document.querySelector('[data-testid="planner-note"]')?.textContent ?? '', buy: document.querySelector('[data-testid="planner-buy-item"]')?.textContent ?? '' })),
    (x) => x.count !== '',
    { timeoutMs: 30_000 }
  )
  check('its planner counts 200 turn-ins of 200 Notes to Marl, and says the +5 is a player report', card.count === '200' && card.buy.startsWith('200 Note to Marl') && card.note.startsWith('Players report +5'), JSON.stringify(card))
  await stepPlannerRung(page, 'ally', '20')
  await page.mouse.move(0, 0)
  await shoot(page, 'faction-planner-truespirit', '[data-testid="planner-card"]')
  await page.click('[data-testid="planner-back"]')
}

const pickerValue = (page: Page, testId: string): Promise<string> =>
  page.evaluate((id) => (document.querySelector(`input[data-testid="${id}"]`) as HTMLInputElement | null)?.value ?? '', testId)

/** The pickers say "Raise Dismal Rage by Xelha"; a mob from the second one swaps the crumb, the card and the page. */
async function stepPlannerSwitch(page: Page): Promise<void> {
  const said = { faction: await pickerValue(page, 'planner-faction'), way: await pickerValue(page, 'planner-way') }
  check('the two pickers say "Raise Dismal Rage by Assist the Great Xelha"', said.faction === 'Dismal Rage' && said.way === XELHA, JSON.stringify(said))
  await page.click('input[data-testid="planner-way"]')
  await page.waitForSelector('[data-testid="planner-way-option"]', { timeout: 15_000 })
  const mob = await page.evaluate(() => {
    const opts = [...document.querySelectorAll('[data-testid="planner-way-option"]')]
    const at = opts.findIndex((o) => o.getAttribute('data-kind') === 'mob')
    return { at, total: opts.length, page: opts[at]?.getAttribute('data-page') ?? '' }
  })
  if (!check('the Quest or mob picker offers a mob that raises Dismal Rage', mob.at >= 0, JSON.stringify(mob))) return
  await page.locator('[data-testid="planner-way-option"]').nth(mob.at).click()
  const after = await settle(
    () =>
      page.evaluate(() => ({
        kind: document.querySelector('[data-testid="planner-page"]')?.getAttribute('data-kind') ?? '',
        crumb: document.querySelector('[data-testid="planner-crumb-name"]')?.textContent ?? '',
        way: (document.querySelector('input[data-testid="planner-way"]') as HTMLInputElement | null)?.value ?? '',
        kill: document.querySelector('[data-testid="planner-kill"]') !== null,
        quest: document.querySelector('[data-testid="quest-page-host"]') !== null
      })),
    (x) => x.kind === 'mob' && x.kill,
    { timeoutMs: 15_000 }
  )
  check('a mob picked from it swaps the crumb and the card to a Kill planner, and the quest page goes', after.kind === 'mob' && after.kill && !after.quest && after.crumb !== XELHA && after.crumb === after.way, JSON.stringify(after))
  await page.mouse.move(0, 0)
  await shoot(page, 'faction-planner-mob', '[data-testid="planner-page"]')
}

/** The pointer under the panel's Dismal Rage need (Heretics and Bloodsabers have their own above it). */
const DISMAL_POINTER = '[data-testid="quests-factions"] [data-testid="faction-repeat-pointer"][data-faction="Dismal Rage"]'

const pointer = (page: Page): Promise<{ faction: string; picks: { page: string; text: string }[] } | null> =>
  page.evaluate((sel) => {
    const p = document.querySelector(sel)
    if (p === null) return null
    return {
      faction: p.getAttribute('data-faction') ?? '',
      picks: [...p.querySelectorAll('[data-testid="faction-repeat-pick"]')].map((e) => ({ page: e.getAttribute('data-page') ?? '', text: e.textContent ?? '' }))
    }
  }, DISMAL_POINTER)

/** What the pointer must say. */
function checkPointer(p: Awaited<ReturnType<typeof pointer>>): void {
  const picks = p?.picks ?? []
  const text = picks[0]?.text ?? ''
  check('the unmet Dismal Rage Kindly need says "Raise it:" with Assist the Great Xelha', picks[0]?.page === XELHA && text.startsWith('Raise it: '), JSON.stringify(p))
  check('with the count held and the turn-ins to Kindly', /you can do 421 now = \+2105/.test(text) && text.includes('~100 to Kindly'), text)
  check('never the quest on screen', picks.every((x) => x.page !== TORRID), JSON.stringify(picks.map((x) => x.page)))
}

async function openTorrid(page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  await settle(() => page.evaluate(() => document.querySelectorAll('[data-testid="quests-row"]').length), (n) => n > 0, { timeoutMs: 60_000 })
  if (!check('The Torrid Corruptor opens', await openQuest(page, TORRID))) return false
  await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  const open = await page.evaluate(() => document.querySelector('[data-testid="quests-factions"]')?.getAttribute('data-open'))
  if (open !== 'true') await page.click('[data-testid="quests-factions-toggle"]')
  return true
}

async function stepQuestPage(page: Page): Promise<void> {
  if (!(await openTorrid(page))) return
  checkPointer(await settle(() => pointer(page), (x) => x !== null && x.picks.length > 0, { timeoutMs: 15_000 }))
  await page.mouse.move(0, 0)
  await shoot(page, 'quest-page-raise-it', '[data-testid="quests-factions"]')
  await page.click(`${DISMAL_POINTER} [data-testid="faction-repeat-pick"] [role="button"]`)
  const opened = await settle(() => page.evaluate(() => document.querySelector('[data-testid="quests-page"]')?.getAttribute('data-page') ?? ''), (x) => x === XELHA, { timeoutMs: 15_000 })
  check("a click on it opens Xelha's quest page in the tab", opened === XELHA, opened)
  await shoot(page, 'quest-page-xelha', '[data-testid="quests-page"]')
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  stageFactionDump(log)
  stageInventory(log)
  const userData = makeUserData()
  try {
    const app = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(app.app)
      await app.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setContentSize(1600, 1000)))
      await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
      await stepFactionsTab(page)
      await stepQuestPage(page)
      if (failures.length) await dumpArtifacts(page, 'faction-repeat-FAIL')
    } finally {
      await app.close()
    }
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})

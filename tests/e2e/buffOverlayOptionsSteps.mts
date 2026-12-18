// buffOverlayOptionsSteps — THE BUFFS OVERLAY'S TWO SAVED OPTIONS, IN THE REAL APP (fork PR #37).
//
// Its own module for the reason the other buff step modules are: the spec that uses it is at the
// factoring ceiling, and this is a narrative of its own.
//
// The rows are pinned in tests/buffOverlayOptions.test.mts and the preference in
// tests/buffOverlayPrefs.test.mts. What only the running app can show is the WIRING: the two
// switches on the Buffs tab reach the overlay's own window through main's store and broadcast.
// "Only show my buffs" takes a pet's row off the overlay and raises no drop notice; "Show checked
// buffs when missing", with the opt-in mode on and a buff checked that is up on the pet but not on
// you, draws that buff under Your buffs in red at 0s.
//
// Runs after stepUnknownSource (the opt-in mode off, Valor's explicit allow kept) and ends the same
// way, both switches back off and the Avatar verdict withdrawn, so nothing downstream inherits it.
// Pictures go to `EQ_E2E_SHOTS` when it is set (windowShot.mts); no check reads one.

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle, settleStable } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { timerRows } from './buffTimerSteps.mjs'
import { shootWindow } from './windowShot.mjs'

const MODE = '[data-testid="buffs-allow-mode"]'
const MISSING = '[data-testid="buffs-overlay-show-missing"]'
const SELF_ONLY = '[data-testid="buffs-overlay-self-only"]'
const SEARCH = '[data-testid="buff-stats-search"] input'
/** Avatar on a pet: the landing sentence engine/crates/fold/tests/pet_buffs_several.rs reads. */
const SPELL = 'Avatar'
const PET = 'Vaner'
const AVATAR_BOX = `[data-testid="buff-stats-row"][data-spell="${SPELL}"] [data-testid="buff-allow-check"]`

function castAvatarOnPet(log: FixtureLog): void {
  const at = new Date()
  log.appendAt(at, `You begin casting ${SPELL}.`)
  log.appendAt(new Date(at.getTime() + 1_000), `${PET} has been infused with the power of an ${SPELL}.`)
}

/** A switch's own state, read off the element (the mode switch names it `data-opt-in`). */
function isOn(page: Page, sel: string): Promise<boolean> {
  return page.evaluate((s) => {
    const el = document.querySelector(s)
    return (el?.getAttribute('data-on') ?? el?.getAttribute('data-opt-in')) === 'true'
  }, sel)
}

/** The rows drawn as missing reminders, `name|time`. */
function reminders(overlay: Page): Promise<string[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-row"][data-missing="true"]')].map(
      (el) => `${el.getAttribute('data-spell') ?? ''}|${(el.querySelector('[data-testid="buff-timer-time"]')?.textContent ?? '').trim()}`
    )
  )
}

function dropNotices(overlay: Page): Promise<string[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-drop"]')].map((e) => e.textContent?.trim() ?? '')
  )
}

async function toggle(page: Page, sel: string, on: boolean): Promise<boolean> {
  if ((await isOn(page, sel)) !== on) await page.click(sel, { timeout: 15_000 })
  return settle(() => isOn(page, sel), (v) => v === on, { timeoutMs: 15_000 })
}

/** The Buffs tab, scrolled to its header, as the player first sees the switches. */
async function shootTab(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await page.evaluate(() => {
    document.querySelector('[data-testid="buffs-overlay-options"]')?.scrollIntoView({ block: 'center' })
  })
  await shootWindow(app, page, name)
}

export async function stepOverlayOptions(app: ElectronApplication, page: Page, overlay: Page, log: FixtureLog): Promise<void> {
  await page.click('[data-testid="nav-buffs"]', { timeout: 15_000 })
  const mounted = await settle(() => countOf(page, SELF_ONLY), (n) => n === 1, { timeoutMs: 20_000 })
  if (!check('the Buffs tab carries the Buffs overlay options', mounted === 1)) return
  check('…both OFF on an install that never touched them', !(await isOn(page, MISSING)) && !(await isOn(page, SELF_ONLY)))
  check(
    '…and "when missing" greyed while the opt-in mode is off',
    (await countOf(page, `${MISSING}.Mui-disabled`)) === 1
  )

  castAvatarOnPet(log)
  const onPet = (r: { name: string; target: string }): boolean => r.name === SPELL && r.target === PET
  const withPet = await settle(() => timerRows(overlay), (r) => r.some(onPet), { timeoutMs: 30_000 })
  if (!check(`${SPELL} on the pet ${PET} draws on the Buffs overlay`, withPet.some(onPet), JSON.stringify(withPet))) return
  await shootTab(app, page, '1-buffs-tab-options-off')
  await shootWindow(app, overlay, '2-overlay-options-off')
  const noticesBefore = await dropNotices(overlay)

  // ---- 1. ONLY SHOW MY BUFFS -------------------------------------------------------------
  await toggle(page, SELF_ONLY, true)
  const mine = await settle(() => timerRows(overlay), (r) => !r.some(onPet), { timeoutMs: 20_000 })
  check('"Only show my buffs" takes the pet\'s row off the overlay', !mine.some(onPet), JSON.stringify(mine))
  check('…and every row left is your own', mine.every((r) => r.target === ''), JSON.stringify(mine))
  const quiet = await settleStable(() => dropNotices(overlay), { timeoutMs: 5_000 })
  check('…with no drop notice: a switch is not a buff dropping', quiet.every((t) => noticesBefore.includes(t)), JSON.stringify(quiet))
  await shootWindow(app, overlay, '3-overlay-self-only')

  // ---- 2. SHOW CHECKED BUFFS WHEN MISSING --------------------------------------------------
  await toggle(page, MODE, true)
  await page.fill(SEARCH, SPELL, { timeout: 15_000 })
  const box = await settle(() => countOf(page, AVATAR_BOX), (n) => n === 1, { timeoutMs: 20_000 })
  if (!check(`the ${SPELL} durations row has its box in opt-in mode`, box === 1)) return
  await page.click(AVATAR_BOX, { timeout: 15_000 })
  await page.fill(SEARCH, '', { timeout: 15_000 })
  check('"when missing" can be pressed once the mode is on', (await countOf(page, `${MISSING}.Mui-disabled`)) === 0)
  check('…and before it is, a checked buff that is not on you draws nothing', (await reminders(overlay)).length === 0)
  await toggle(page, MISSING, true)
  const shown = await settle(() => reminders(overlay), (r) => r.length > 0, { timeoutMs: 20_000 })
  check(
    `with it on, ${SPELL} (up on the pet, not on you) draws as a reminder at 0s`,
    shown.includes(`${SPELL}|0s`) && shown.length === 1,
    JSON.stringify(shown)
  )
  const red = await overlay.evaluate(() => {
    const row = document.querySelector('[data-testid="buff-timer-row"][data-missing="true"]')
    return row === null ? '' : getComputedStyle(row).borderLeftColor
  })
  check('…in red', red === 'rgb(224, 122, 106)', red)
  await shootTab(app, page, '4-buffs-tab-options-on')
  await shootWindow(app, overlay, '5-overlay-missing-and-self-only')

  // ---- 3. PUT IT BACK ------------------------------------------------------------------------
  await toggle(page, MISSING, false)
  await toggle(page, SELF_ONLY, false)
  await page.fill(SEARCH, SPELL, { timeout: 15_000 })
  await settle(() => countOf(page, AVATAR_BOX), (n) => n === 1, { timeoutMs: 20_000 })
  await page.click(AVATAR_BOX, { timeout: 15_000 })
  await page.fill(SEARCH, '', { timeout: 15_000 })
  await toggle(page, MODE, false)
  const back = await settle(() => timerRows(overlay), (r) => r.some(onPet), { timeoutMs: 20_000 })
  check('switched back off, the pet\'s row is drawn again and no reminder is left', back.some(onPet) && (await reminders(overlay)).length === 0, JSON.stringify(back))
}

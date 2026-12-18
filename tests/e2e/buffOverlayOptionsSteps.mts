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
// you, draws that buff under Your buffs in red at 0s; a checked pet-only buff (Burnout) that wears off
// the pet is missing in the pet's block, never on you.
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
/** Avatar and Burnout on a pet: the sentences engine/crates/fold/tests/pet_buffs_several.rs reads. */
const SPELL = 'Avatar'
const PET_ONLY = 'Burnout'
const PET = 'Vaner'

function castAvatarOnPet(log: FixtureLog): void {
  const at = new Date()
  log.appendAt(at, `You begin casting ${SPELL}.`)
  log.appendAt(new Date(at.getTime() + 1_000), `${PET} has been infused with the power of an ${SPELL}.`)
}

/** Burnout: the catalog lands it only on a pet. The pet's claim makes Vaner yours, so the unnamed
 *  `Your pet's ... has worn off.` line finds it (pet_buffs_several.rs, the same order). */
function castBurnoutOnPet(log: FixtureLog): void {
  const at = new Date()
  log.appendAt(at, `You begin casting ${PET_ONLY}.`)
  log.appendAt(new Date(at.getTime() + 1_000), `${PET} goes berserk.`)
  log.appendAt(new Date(at.getTime() + 2_000), `${PET} told you, 'Attacking a gnoll Master.'`)
}

/** A switch's own state, read off the element (the mode switch names it `data-opt-in`). */
function isOn(page: Page, sel: string): Promise<boolean> {
  return page.evaluate((s) => {
    const el = document.querySelector(s)
    return (el?.getAttribute('data-on') ?? el?.getAttribute('data-opt-in')) === 'true'
  }, sel)
}

/** The rows drawn as missing reminders, `name|time|target` (target empty: yours). */
function reminders(overlay: Page): Promise<string[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-row"][data-missing="true"]')].map(
      (el) =>
        `${el.getAttribute('data-spell') ?? ''}|${(el.querySelector('[data-testid="buff-timer-time"]')?.textContent ?? '').trim()}|${el.getAttribute('data-target') ?? ''}`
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

/** Check or uncheck one spell's box from the durations search (opt-in mode must be on). */
async function setBox(page: Page, spell: string, checked: boolean): Promise<boolean> {
  const box = `[data-testid="buff-stats-row"][data-spell="${spell}"] [data-testid="buff-allow-check"]`
  await page.fill(SEARCH, spell, { timeout: 15_000 })
  const found = await settle(() => countOf(page, box), (n) => n === 1, { timeoutMs: 20_000 })
  if (found !== 1) return false
  const state = (): Promise<boolean> => page.evaluate((s) => document.querySelector(s)?.getAttribute('data-checked') === 'true', box)
  if ((await state()) !== checked) await page.click(box, { timeout: 15_000 })
  const ok = (await settle(state, (v) => v === checked, { timeoutMs: 15_000 })) === checked
  await page.fill(SEARCH, '', { timeout: 15_000 })
  return ok
}

/** The Buffs tab, scrolled to its header, as the player first sees the switches. */
async function shootTab(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await page.evaluate(() => {
    document.querySelector('[data-testid="buffs-overlay-options"]')?.scrollIntoView({ block: 'center' })
  })
  await shootWindow(app, page, name)
}

const onPet = (spell: string) => (r: { name: string; target: string }): boolean => r.name === spell && r.target === PET

/**
 * A pet-only buff (Burnout) checked: up on the pet it is not missing; once it wears off the pet it is
 * missing in the pet's block, and never on you. Enters with the mode and "missing" on, Avatar checked.
 */
async function stepPetOnly(app: ElectronApplication, overlay: Page, page: Page, log: FixtureLog): Promise<void> {
  castBurnoutOnPet(log)
  castAvatarOnPet(log)
  if (!check(`the ${PET_ONLY} durations row has its box`, await setBox(page, PET_ONLY, true))) return
  const up = await settle(() => timerRows(overlay), (r) => r.some(onPet(PET_ONLY)), { timeoutMs: 30_000 })
  check(`${PET_ONLY} (pet-only, checked) draws on ${PET}`, up.some(onPet(PET_ONLY)), JSON.stringify(up))
  const whileUp = await settleStable(() => reminders(overlay), { timeoutMs: 5_000 })
  check(`…and while it is up on the pet it is not missing anywhere`, !whileUp.some((r) => r.startsWith(`${PET_ONLY}|`)), JSON.stringify(whileUp))

  await setBox(page, SPELL, false)
  log.appendAt(new Date(), `Your pet's ${PET_ONLY} spell has worn off.`)
  const gone = await settle(() => reminders(overlay), (r) => r.includes(`${PET_ONLY}|0s|${PET}`), { timeoutMs: 30_000 })
  check(`worn off the pet, ${PET_ONLY} is missing in ${PET}'s block at 0s`, gone.includes(`${PET_ONLY}|0s|${PET}`), JSON.stringify(gone))
  check(`…and never on you`, !gone.includes(`${PET_ONLY}|0s|`), JSON.stringify(gone))
  await shootWindow(app, overlay, '6-overlay-pet-only-missing')

  await setBox(page, SPELL, true)
  const both = await settle(() => reminders(overlay), (r) => r.includes(`${SPELL}|0s|`), { timeoutMs: 20_000 })
  check(`with ${SPELL} checked again, a self buff and a pet-only buff are missing side by side`, both.includes(`${SPELL}|0s|`) && both.includes(`${PET_ONLY}|0s|${PET}`), JSON.stringify(both))
  await shootWindow(app, overlay, '7-overlay-self-and-pet-only-missing')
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
  const withPet = await settle(() => timerRows(overlay), (r) => r.some(onPet(SPELL)), { timeoutMs: 30_000 })
  if (!check(`${SPELL} on the pet ${PET} draws on the Buffs overlay`, withPet.some(onPet(SPELL)), JSON.stringify(withPet))) return
  await shootTab(app, page, '1-buffs-tab-options-off')
  await shootWindow(app, overlay, '2-overlay-options-off')
  const noticesBefore = await dropNotices(overlay)

  // ---- 1. ONLY SHOW MY BUFFS -------------------------------------------------------------
  await toggle(page, SELF_ONLY, true)
  const mine = await settle(() => timerRows(overlay), (r) => !r.some(onPet(SPELL)), { timeoutMs: 20_000 })
  check('"Only show my buffs" takes the pet\'s row off the overlay', !mine.some(onPet(SPELL)), JSON.stringify(mine))
  check('…and every row left is your own', mine.every((r) => r.target === ''), JSON.stringify(mine))
  const quiet = await settleStable(() => dropNotices(overlay), { timeoutMs: 5_000 })
  check('…with no drop notice: a switch is not a buff dropping', quiet.every((t) => noticesBefore.includes(t)), JSON.stringify(quiet))
  await shootWindow(app, overlay, '3-overlay-self-only')

  // ---- 2. SHOW CHECKED BUFFS WHEN MISSING --------------------------------------------------
  await toggle(page, MODE, true)
  if (!check(`the ${SPELL} durations row has its box in opt-in mode`, await setBox(page, SPELL, true))) return
  check('"when missing" can be pressed once the mode is on', (await countOf(page, `${MISSING}.Mui-disabled`)) === 0)
  check('…and before it is, a checked buff that is not on you draws nothing', (await reminders(overlay)).length === 0)
  await toggle(page, MISSING, true)
  const shown = await settle(() => reminders(overlay), (r) => r.length > 0, { timeoutMs: 20_000 })
  check(
    `with it on, ${SPELL} (up on the pet, not on you) draws as a reminder at 0s`,
    shown.includes(`${SPELL}|0s|`) && shown.length === 1,
    JSON.stringify(shown)
  )
  const red = await overlay.evaluate(() => {
    const row = document.querySelector('[data-testid="buff-timer-row"][data-missing="true"]')
    return row === null ? '' : getComputedStyle(row).borderLeftColor
  })
  check('…in red', red === 'rgb(224, 122, 106)', red)
  await shootTab(app, page, '4-buffs-tab-options-on')
  await shootWindow(app, overlay, '5-overlay-missing-and-self-only')

  // ---- 3. A PET-ONLY BUFF ----------------------------------------------------------------------
  await toggle(page, SELF_ONLY, false)
  await stepPetOnly(app, overlay, page, log)

  // ---- 4. PUT IT BACK ------------------------------------------------------------------------
  await toggle(page, MISSING, false)
  await setBox(page, SPELL, false)
  await setBox(page, PET_ONLY, false)
  await toggle(page, MODE, false)
  const back = await settle(() => timerRows(overlay), (r) => r.some(onPet(SPELL)), { timeoutMs: 20_000 })
  check('switched back off, the pet\'s row is drawn again and no reminder is left', back.some(onPet(SPELL)) && (await reminders(overlay)).length === 0, JSON.stringify(back))
}

/**
 * Headless Electron spec for the sidebar's CONFIG → OVERLAYS page (owner, 2026-11-28: "I don't see
 * the overlay as a tab/page in the sidebar under config as a 2ndary location?").
 *
 * WIRING ONLY. Which components the page draws is pinned in tests/overlaysPage.test.mts. This
 * proves what only the real app can: the nav row opens the page, the page's on/off row opens and
 * closes a real overlay window and reads main's push back, the Preferences cards it embeds mount
 * behind the hydration gate, its link lands on Preferences → Combat, the rows sit indented under
 * their headers in a real layout, the title bar's menu still carries its rows and actions, and a star, Favorites
 * only and a folding header work in both (2026-12-17).
 *
 * Run: `npm run test:e2e -- overlays-page` (or node --import tsx this file).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const NAV = '[data-testid="nav-overlays"]'
const VIEW = '[data-testid="overlays-view"]'
const LIST = '[data-testid="overlays-page-list"]'
const ROW = '[data-testid="overlays-page-list-xp"]'

const checked = (p: Page, sel: string): Promise<boolean> =>
  p.$eval(`${sel} input[type="checkbox"]`, (el) => (el as HTMLInputElement).checked).catch(() => false)

const padLeft = (p: Page, sel: string): Promise<number> =>
  p.$eval(sel, (el) => parseFloat(getComputedStyle(el).paddingLeft)).catch(() => -1)

async function stepOpenPage(page: Page): Promise<void> {
  await page.waitForSelector(NAV, { timeout: 60_000 })
  await page.click(NAV)
  const mounted = await settle(() => countOf(page, LIST), (n) => n === 1, { timeoutMs: 20_000 })
  check('the Overlays nav row opens the page with the on/off list', mounted === 1 && (await countOf(page, VIEW)) === 1)
  const selected = await page.$eval(NAV, (el) => el.classList.contains('Mui-selected')).catch(() => false)
  check('the nav row reads selected', selected)
  for (const id of ['overlays-page-show', 'overlays-page-look', 'overlays-page-rules']) {
    check(`the ${id} block mounts behind the Preferences gate`, (await countOf(page, `[data-testid="prefs-section-${id}"]`)) === 1)
  }
  for (const id of ['raise', 'unlock-all', 'reset', 'close-to-tray']) {
    check(`the page carries the ${id} action`, (await countOf(page, `[data-testid="overlays-page-list-${id}"]`)) === 1)
  }
}

async function stepIndent(page: Page): Promise<void> {
  const header = await padLeft(page, '[data-testid="overlays-page-list-group-info"]')
  const row = await padLeft(page, ROW)
  const action = await padLeft(page, '[data-testid="overlays-page-list-raise"]')
  check('a row sits 12px in from its group header', header > 0 && row - header === 12, `${String(header)} / ${String(row)}`)
  check('the action rows stay flush with the headers', action === header, `${String(action)} / ${String(header)}`)
}

async function stepToggle(page: Page, app: Parameters<typeof overlayWindow>[0]): Promise<void> {
  check('the XP overlay starts closed', !(await checked(page, ROW)))
  await page.click(ROW)
  const overlay = await overlayWindow(app, 'xp')
  check('the page row opens a ?kind=xp window', overlay !== null)
  const on = await settle(() => checked(page, ROW), (v) => v, { timeoutMs: 10_000 })
  check("the row ticks from main's push", on)
  await page.click(ROW)
  const off = await settle(() => checked(page, ROW), (v) => !v, { timeoutMs: 10_000 })
  check('a second click closes it again', !off)
}

/** The way out of a lock whose own button does not answer (fork issue #62): the main window unlocks the overlay, its page
 *  hears it, and the window takes the mouse again. */
async function stepUnlockAll(page: Page, app: Parameters<typeof overlayWindow>[0]): Promise<void> {
  const row = '[data-testid="overlays-page-list-unlock-all"]'
  await page.click(row)
  check('with nothing locked, Unlock all says so', /No open overlay was locked/.test(await settle(() => page.innerText(row), (t) => /was locked/.test(t), { timeoutMs: 5_000 })))
  await page.click(ROW)
  const overlay = await overlayWindow(app, 'xp')
  if (overlay === null) {
    check('the XP overlay opens to be locked', false)
    return
  }
  const isLocked = (): Promise<boolean> =>
    overlay.evaluate(async () => (await (window as unknown as { eqOverlay: { getConfig: () => Promise<{ locked: boolean }> } }).eqOverlay.getConfig()).locked)
  const lockButton = '[aria-label="Lock (click-through)"]'
  await overlay.waitForSelector(lockButton, { timeout: 20_000 })
  await overlay.click(lockButton)
  check('its own button locks it', await settle(isLocked, (v) => v, { timeoutMs: 5_000 }))
  check('…and a locked overlay shows no button with the pointer elsewhere', (await settle(() => countOf(overlay, lockButton), (n) => n === 0, { timeoutMs: 5_000 })) === 0)
  await page.click(row)
  check('Unlock all overlays unlocks it', !(await settle(isLocked, (v) => !v, { timeoutMs: 5_000 })))
  check('…its page draws its controls again', (await settle(() => countOf(overlay, lockButton), (n) => n === 1, { timeoutMs: 5_000 })) === 1)
  const ignored = await app.evaluate(() => (globalThis as unknown as { __eqOverlayPointerWatch: { applied: () => Record<string, boolean> } }).__eqOverlayPointerWatch.applied().xp)
  check('…and its window takes the mouse', !ignored)
  check('the row says how many it unlocked', /Unlocked 1 overlay/.test(await page.innerText(row)))
  await page.click(ROW)
  await settle(() => checked(page, ROW), (v) => !v, { timeoutMs: 10_000 })
}

interface OverlayBridge {
  eqOverlay: { getConfig: () => Promise<{ locked: boolean }> }
}

/**
 * A ROW'S OWN LOCK (owner, 2026-12-30: "Can we add an unlock to the main application next to each overlay option in tht drop
 * down so he can unlock it"). With the menu open: it shows the lock, follows the overlay's own button, changes only the
 * lock, and the keyboard reaches it.
 */
async function stepRowLock(page: Page, app: Parameters<typeof overlayWindow>[0]): Promise<void> {
  const menuRow = '[data-testid="overlay-menu-xp"]'
  const lock = '[data-testid="overlay-menu-lock-xp"]'
  const named = (want: string): Promise<boolean> =>
    settle(() => page.getAttribute(lock, 'aria-label'), (n) => n?.startsWith(want) === true, { timeoutMs: 5_000 }).then((n) => n?.startsWith(want) === true)
  const menuOpen = async (): Promise<boolean> => (await countOf(page, menuRow)) === 1
  await page.click('[aria-label="Floating DPS overlays"]')
  await page.waitForSelector(lock, { timeout: 10_000 })
  check("a closed overlay's lock cannot be pressed", await page.isDisabled(lock))
  await page.click(`${lock} >> xpath=..`)
  check('…and a press on it does not turn the overlay on', !(await checked(page, menuRow)))
  check('the con card has no lock in its row', (await countOf(page, '[data-testid="overlay-menu-conCard"]')) === 1 && (await countOf(page, '[data-testid="overlay-menu-lock-conCard"]')) === 0)

  await page.click(menuRow)
  const overlay = await overlayWindow(app, 'xp')
  if (overlay === null) {
    check('the XP overlay opens from the menu', false)
    return
  }
  const isLocked = (want: boolean): Promise<boolean> =>
    settle(() => overlay.evaluate(async () => (await (window as unknown as OverlayBridge).eqOverlay.getConfig()).locked), (v) => v === want, { timeoutMs: 5_000 }).then((v) => v === want)
  const ownLock = '[aria-label="Lock (click-through)"]'
  await overlay.waitForSelector(ownLock, { timeout: 20_000 })
  check('open and unlocked, the row offers Lock', (await named('Lock ')) && !(await page.isDisabled(lock)))
  await overlay.click(ownLock)
  check("the row follows the overlay's own button while the menu is open", (await named('Unlock ')) && (await menuOpen()))
  check('…and says Locked in words', /Locked/.test(await page.innerText(menuRow)))

  const second = '[data-testid="overlay-menu-fight"]'
  await page.click(second)
  await settle(() => checked(page, second), (v) => v, { timeoutMs: 10_000 })
  await shootWindow(app, page, 'overlay-menu-locks')

  await page.click(lock)
  check('its Unlock unlocks the overlay', (await isLocked(false)) && (await named('Lock ')))
  check("…the overlay draws its own button again", (await settle(() => countOf(overlay, ownLock), (n) => n === 1, { timeoutMs: 5_000 })) === 1)
  check('…the overlay stays on and the menu stays open', (await checked(page, menuRow)) && (await menuOpen()))
  await page.click(lock)
  check('pressed again it locks', (await isLocked(true)) && (await named('Unlock ')))

  await page.focus(menuRow)
  await page.keyboard.press('ArrowRight')
  const focused = (): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null)
  check('the right arrow goes from the row to its lock', (await focused()) === 'overlay-menu-lock-xp', String(await focused()))
  await page.keyboard.press('Enter')
  check('…Enter there unlocks, and leaves the overlay on', (await isLocked(false)) && (await checked(page, menuRow)))
  await page.keyboard.press('Space')
  check('…Space locks it once, not twice', (await isLocked(true)) && (await named('Unlock ')) && (await checked(page, menuRow)))
  await page.keyboard.press('ArrowLeft')
  check('the left arrow goes back to the row', (await focused()) === 'overlay-menu-xp')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const after = await focused()
  check('the down arrow goes on to the next row', after !== null && !after.includes('-lock-') && after !== 'overlay-menu-xp', String(after))
  await page.click(lock)
  await isLocked(false)
  await page.click(second)
  await page.click(menuRow)
  await settle(() => checked(page, menuRow), (v) => !v, { timeoutMs: 10_000 })
  await page.keyboard.press('Escape')
  await settle(() => countOf(page, menuRow), (n) => n === 0, { timeoutMs: 10_000 })
  check("the page's rows carry the lock too", (await countOf(page, '[data-testid="overlays-page-list-lock-xp"]')) === 1)
  await shootWindow(app, page, 'overlays-page-locks')
}

async function stepTitleMenu(page: Page): Promise<void> {
  await page.click('[aria-label="Floating DPS overlays"]')
  const menu = await settle(() => countOf(page, '[data-testid="overlay-menu-xp"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('the title bar menu still lists the overlays', menu === 1)
  for (const id of ['raise', 'unlock-all', 'reset', 'close-to-tray']) {
    check(`…and its ${id} row`, (await countOf(page, `[data-testid="overlay-menu-${id}"]`)) === 1)
  }
  await page.keyboard.press('Escape')
  await settle(() => countOf(page, '[data-testid="overlay-menu-xp"]'), (n) => n === 0, { timeoutMs: 10_000 })
}

/**
 * STARS, FAVORITES ONLY AND FOLDS (owner, 2026-12-17: "collapsable headers now for this drop down overlay thing ...
 * favorite an overlay and a option to only show favoriates"; "that same functionality needs to extend to this page").
 * One star list for both; Favorites only and the folds are each place's own.
 */
async function stepFavorites(page: Page): Promise<void> {
  const pressed = (sel: string): Promise<string | null> => page.getAttribute(sel, 'aria-pressed').catch(() => null)
  await page.click('[data-testid="overlays-page-list-star-xp"]')
  check('a star on the page is pressed', (await settle(() => pressed('[data-testid="overlays-page-list-star-xp"]'), (v) => v === 'true', { timeoutMs: 5_000 })) === 'true')
  await page.click('[aria-label="Floating DPS overlays"]')
  await settle(() => countOf(page, '[data-testid="overlay-menu-xp"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('…and the same overlay is starred in the menu', (await pressed('[data-testid="overlay-menu-star-xp"]')) === 'true')
  await page.click('[data-testid="overlay-menu-favorites-only"]')
  const only = await settle(() => countOf(page, '[data-testid="overlay-menu-fight"]'), (n) => n === 0, { timeoutMs: 5_000 })
  check('Favorites only in the menu lists the star and leaves the rest out', only === 0 && (await countOf(page, '[data-testid="overlay-menu-xp"]')) === 1)
  check('…and says how many it leaves out', (await countOf(page, '[data-testid="overlay-menu-hidden"]')) === 1)
  await page.click('[data-testid="overlay-menu-favorites-only"]')
  await page.keyboard.press('Escape')
  await settle(() => countOf(page, '[data-testid="overlay-menu-xp"]'), (n) => n === 0, { timeoutMs: 10_000 })
  check("the page keeps its own Favorites only: every row still listed", (await countOf(page, '[data-testid="overlays-page-list-fight"]')) === 1)
  await page.click('[data-testid="overlays-page-list-group-combat"]')
  const folded = await settle(() => countOf(page, '[data-testid="overlays-page-list-fight"]'), (n) => n === 0, { timeoutMs: 5_000 })
  check('a header folds its rows away', folded === 0 && (await page.getAttribute('[data-testid="overlays-page-list-group-combat"]', 'aria-expanded')) === 'false')
  check('…and still says how many of them are on', /of 5 on|none on/.test(await page.innerText('[data-testid="overlays-page-list-group-combat-on"]')))
  await page.click('[data-testid="overlays-page-list-group-combat"]')
  check('pressed again it opens', (await settle(() => countOf(page, '[data-testid="overlays-page-list-fight"]'), (n) => n === 1, { timeoutMs: 5_000 })) === 1)
  await page.click('[data-testid="overlays-page-list-star-xp"]')
}

async function stepCombatLink(page: Page): Promise<void> {
  await page.click('[data-testid="overlays-page-open-combat"]')
  const landed = await settle(() => countOf(page, '[data-testid="prefs-section-combat"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('the Combat link lands on Preferences → Combat', landed === 1)
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  page.on('pageerror', (e) => consoleErrors.push(String(e)))
  try {
    await stepOpenPage(page)
    await stepIndent(page)
    await stepToggle(page, app)
    await stepUnlockAll(page, app)
    await stepRowLock(page, app)
    await stepTitleMenu(page)
    await stepFavorites(page)
    await stepCombatLink(page)
    check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'overlays-page')
    await close()
  }
  reportRun()
}

void main()

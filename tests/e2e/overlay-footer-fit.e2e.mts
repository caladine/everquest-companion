/**
 * Headless Electron spec: A- AND A+ STAY WHOLE AND CLICKABLE AT THE SMALLEST WINDOW (0.1.90's known issue: "The smallest XP
 * and Quests overlays cut off the text size buttons").
 *
 * Every overlay whose footer holds the text size buttons, dragged to the smallest size the app allows, at the smallest, the
 * normal and the largest text: both buttons are measured against the window, and the point in the middle of each must reach
 * the button itself, not something drawn over it. Then what makes the XP and Quests windows' chrome tallest is staged (a
 * slice with a zone; every line the Quests window draws beside its list), and a real press on A+ has to land.
 *
 * Run: `npm run test:e2e -- overlay-footer-fit`. `EQ_E2E_SHOTS=<folder>` keeps pictures of the XP and Quests windows.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { MIN_H, MIN_W } from './overlayMinSizeSteps.mjs'
import { shootWindow } from './windowShot.mjs'

/** Every kind with A- / A+ in a footer that is dragged to a size (the strips and the stat line fit their own content). */
const KINDS = ['xp', 'quests', 'fight', 'overall', 'heal-fight', 'heal-overall', 'events', 'buffs', 'debuffs', 'respawn', 'skyQuests', 'gaps', 'swing', 'zoneLoot', 'spellSet', 'crawl', 'motes', 'mapPins'] as const
const SIZES = [1, 2, 0.8] as const

const setConfig = (o: Page, patch: Record<string, unknown>): Promise<unknown> =>
  o.evaluate((p) => (window as unknown as { eqOverlay: { setConfig: (x: unknown) => Promise<unknown> } }).eqOverlay.setConfig(p), patch)

/** The size the window's own buttons name ("Larger text (200%)"). */
const sizeSaid = (o: Page): Promise<string> => o.evaluate(() => /\((\d+)%\)/.exec(document.querySelector('button[aria-label^="Larger text"]')?.getAttribute('aria-label') ?? '')?.[1] ?? '')

async function resize(app: ElectronApplication, o: Page, width: number, height: number): Promise<string> {
  const win = await app.browserWindow(o)
  await win.evaluate((w, s) => w.setBounds({ ...w.getBounds(), ...s }), { width, height })
  return settle(() => o.evaluate(() => `${String(window.innerWidth)}x${String(window.innerHeight)}`), (s) => s === `${String(width)}x${String(height)}`, { timeoutMs: 8_000 })
}

/** What is wrong with the two buttons now: missing, past an edge, or covered; empty when both are whole and take the pointer. */
const faults = (o: Page): Promise<string[]> =>
  o.evaluate(() => {
    const out: string[] = []
    for (const name of ['Smaller text', 'Larger text']) {
      const el = document.querySelector(`button[aria-label^="${name}"]`)
      if (el === null) {
        out.push(`${name}: not drawn`)
        continue
      }
      const r = el.getBoundingClientRect()
      const at = `${String(Math.round(r.left))},${String(Math.round(r.top))} to ${String(Math.round(r.right))},${String(Math.round(r.bottom))}`
      if (r.width < 8 || r.height < 8 || r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) out.push(`${name}: cut off (${at})`)
      else if (document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2) !== el) out.push(`${name}: covered (${at})`)
    }
    return out
  })

/** The buttons above and below the list that are drawn but cut: their bottom edge is past the window or under another part. */
const cutButtons = (o: Page): Promise<string[]> =>
  o.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((el) => el.closest('[style*="overflow-y"], [style*="overflow: hidden auto"]') === null)
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 2)
        return hit === null || !el.contains(hit)
      })
      .map((el) => el.getAttribute('aria-label') ?? el.textContent ?? '?')
  )

/** Both buttons at the smallest window, at each text size. The window is left there, at normal text. */
async function stepWhole(app: ElectronApplication, o: Page, what: string, shot?: string): Promise<void> {
  const got = await resize(app, o, MIN_W, MIN_H)
  check(`${what}: the smallest window is ${String(MIN_W)}x${String(MIN_H)}`, got === `${String(MIN_W)}x${String(MIN_H)}`, got)
  for (const textScale of SIZES) {
    const pct = String(Math.round(textScale * 100))
    await setConfig(o, { textScale })
    await settle(() => sizeSaid(o), (s) => s === pct, { timeoutMs: 8_000 })
    const bad = await settle(() => faults(o), (f) => f.length === 0, { timeoutMs: 1_500 })
    if (shot !== undefined) await shootWindow(app, o, `${shot}-${pct}`)
    check(`${what}: A- and A+ are whole and take the pointer at ${pct}% text`, bad.length === 0, bad.join('; '))
    // Map pins is sized to the game's map: at the floor its chips cover its title bar, known and left (areas/overlays.md)
    if (what === 'mapPins') continue
    const cut = await cutButtons(o)
    check(`${what}: no other button is drawn cut at ${pct}% text`, cut.length === 0, cut.join('; '))
  }
  await setConfig(o, { textScale: 1 })
  await settle(() => sizeSaid(o), (s) => s === '100', { timeoutMs: 8_000 })
}

/** A real press on A+ where it stands in the smallest window (a locator's click would first scroll a cut-off button into view). */
async function stepPress(o: Page, what: string): Promise<void> {
  const box = await o.locator('button[aria-label^="Larger text"]').boundingBox()
  if (box !== null) await o.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const said = await settle(() => sizeSaid(o), (s) => s === '110', { timeoutMs: 5_000 })
  check(`${what}: a press on A+ makes the text larger`, said === '110', said)
  await setConfig(o, { textScale: 1 })
}

const TOGGLES = '[data-testid^="xp-toggle-"]'
const TOOLS = '[data-testid="quest-overlay-ready"]'

/** The XP window on a slice with a zone, where its footer has the most buttons; they are back once there is room. */
async function stepXp(app: ElectronApplication, o: Page): Promise<void> {
  await setConfig(o, { xpSlice: 'zone' })
  const zoned = await settle(() => countOf(o, '[data-testid="xp-tier"]'), (n) => n === 1, { timeoutMs: 20_000 })
  check('XP: a zone slice adds the tier button', zoned === 1)
  await shootWindow(app, o, 'xp-roomy')
  await stepWhole(app, o, 'XP on a zone', 'xp-min')
  await stepPress(o, 'XP on a zone')
  await resize(app, o, 380, 320)
  const back = await settle(() => countOf(o, TOGGLES), (n) => n > 0, { timeoutMs: 5_000 })
  check('XP: in a larger window its row buttons are drawn', back > 0 && (await countOf(o, '[data-testid="xp-basis"]')) === 1, String(back))
}

/** The Quests window with every line it can draw beside its list: the log note and the two status lines. */
async function stepQuests(app: ElectronApplication, page: Page, o: Page): Promise<void> {
  await page.evaluate(() => {
    const entries = ['1', '2'].map((id) => ({ id, ts: Date.now(), signal: 'questItemKeep', line: `Looted a quest item, number ${id}` }))
    localStorage.setItem('eq.questItemLog', JSON.stringify({ entries }))
    const at = 'eq.questOverlay.rows'
    localStorage.setItem(at, JSON.stringify({ ...(JSON.parse(localStorage.getItem(at) ?? '{}') as object), logNote: 'Still reading your log for quest steps.' }))
  })
  const lines = await settle(() => countOf(o, '[data-testid="quest-overlay-status-line"], [data-testid="quest-overlay-log-note"]'), (n) => n === 3, { timeoutMs: 10_000 })
  check('Quests: the log note and two status lines are drawn beside the list', lines === 3, String(lines))
  await shootWindow(app, o, 'quests-roomy')
  await stepWhole(app, o, 'Quests', 'quests-min')
  await stepPress(o, 'Quests')
  await resize(app, o, 380, 320)
  check('Quests: in a larger window its switches are drawn', (await settle(() => countOf(o, TOOLS), (n) => n === 1, { timeoutMs: 5_000 })) === 1)
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  const toggle = (kind: string): Promise<boolean> => page.evaluate((k) => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay(k), kind)
  try {
    for (const kind of KINDS) {
      await toggle(kind)
      const o = await overlayWindow(app, kind)
      if (!check(`${kind}: the overlay opens`, o !== null) || o === null) continue
      const drawn = await settle(() => countOf(o, 'button[aria-label^="Larger text"]'), (n) => n === 1, { timeoutMs: 20_000 })
      if (!check(`${kind}: it draws A- and A+`, drawn === 1)) continue
      if (kind === 'xp') await stepXp(app, o)
      else if (kind === 'quests') await stepQuests(app, page, o)
      else await stepWhole(app, o, kind)
      await toggle(kind)
    }
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'overlay-footer-fit')
    await close()
  }
  reportRun()
}

void main()

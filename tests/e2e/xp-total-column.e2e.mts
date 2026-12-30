/**
 * THE XP OVERLAY'S TOTAL COLUMN (LeBigNasty, fork issue #63), over 40 minutes of made-up farming played into the live log.
 * What a row states is unit-tested (tests/xpOverlay.test.mts); here is what needs a real window: one heading over the
 * totals and lined up with them, no rate under it, and at every size and text size the rate and the total whole, with
 * the unit drawn whole or not at all.
 *
 * Run: `npm run test:e2e -- xp-total-column`. `EQ_E2E_SHOTS=<folder>` keeps a picture of each size.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, type FixtureLog } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const MIN = 60_000
const SIZES = [{ width: 380, height: 320 }, { width: 220, height: 260 }, { width: 140, height: 260 }, { width: 140, height: 90 }] as const
const TEXT = [0.8, 1, 2] as const

const setConfig = (o: Page, patch: Record<string, unknown>): Promise<unknown> =>
  o.evaluate((p) => (window as unknown as { eqOverlay: { setConfig: (x: unknown) => Promise<unknown> } }).eqOverlay.setConfig(p), patch)

/** A login and 40 minutes of play up to now: experience and coin every two minutes, two AAs, and five kinds of mote and fragment. */
function play(log: FixtureLog): void {
  const start = Date.now() - 41 * MIN
  const drops: Record<number, string[]> = { 4: ['Mote of Lesser Potential'], 22: ['Mote of Superior Potential'], 28: ['Fragment of Major Potential'], 38: ['Fragment of Major Potential', 'Mote of Infinitesimal Potential'] }
  log.appendAt(new Date(start), 'Welcome to EverQuest Legends!', "You have entered Nagafen's Lair.")
  for (let m = 2; m <= 40; m += 2) {
    const lines = ['You gain experience! (1.880%)', 'You receive 2 platinum, 4 gold and 3 silver from the corpse.', ...(m === 20 || m === 34 ? ['You have gained 2 ability point(s)!  You now have 6 ability point(s).'] : []), ...(drops[m] ?? []), ...(m % 6 === 0 ? ['Mote of Lesser Potential', 'Mote of Major Potential'] : []), ...(m % 4 === 0 ? ['Mote of Lesser Potential'] : [])]
    log.appendAt(new Date(start + m * MIN), ...lines.map((l) => (/^(Mote|Fragment) of/.test(l) ? `--You have looted a ${l} from a zol ghoul knight's corpse.--` : l)))
  }
}

interface Look {
  /** the ids of the rows above and below the heading */
  above: string[]
  below: string[]
  headings: number
  /** what is wrong: a figure cut or off the pane, a unit drawn in part, a total out of line with the heading */
  bad: string[]
  /** how many units are drawn */
  units: number
  text: string[]
}

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
/** Row by row: the words' own boxes, and the box that hides a unit with no room (`clip`). A row with no total has none. */
interface RowBoxes {
  id: string
  top: number
  words: string[]
  figures: { value: Box; total: Box; unit: Box; clip: Box } | null
}

const measure = (o: Page): Promise<{ edge: number; heads: Box[]; rows: RowBoxes[] }> =>
  o.evaluate(() => {
    const pane = document.querySelector('[data-testid="xp-rows"]') as HTMLElement
    const range = document.createRange()
    // Methods of an object, not named functions: tsx's keepNames would add __name(), which the page does not have.
    const box = {
      plain(r: DOMRect): Box {
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
      },
      words(el: Element): Box {
        range.selectNodeContents(el)
        return this.plain(range.getBoundingClientRect())
      }
    }
    return {
      edge: pane.getBoundingClientRect().left + pane.clientWidth,
      heads: [...document.querySelectorAll('[data-testid="xp-total-heading"]')].map((el) => box.words(el)),
      rows: [...document.querySelectorAll('[data-testid^="xp-row-"]')].map((r) => {
        const total = r.querySelector('[data-testid="xp-total"]')
        const value = r.querySelector('[data-testid="xp-value"]') as HTMLElement
        return {
          id: (r.getAttribute('data-testid') ?? '').replace('xp-row-', ''),
          top: r.getBoundingClientRect().top,
          words: [...r.querySelectorAll('span')].map((s) => [...s.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('')).filter((t) => t !== ''),
          figures: total && { value: box.words(value), total: box.words(total), unit: box.words(value.nextElementSibling as Element), clip: box.plain((value.parentElement as Element).getBoundingClientRect()) }
        }
      })
    }
  })

const unitDrawn = (f: NonNullable<RowBoxes['figures']>): boolean => f.unit.top < f.clip.bottom - 1

/** What is wrong with one row's figures. */
function faultsOf(f: NonNullable<RowBoxes['figures']>, edge: number, headRight: number): string[] {
  const off = (b: Box): boolean => b.right - b.left < 2 || b.left < 0 || b.right > edge + 0.5
  return [
    ...(off(f.value) || off(f.total) ? ['a figure is past the edge'] : []),
    ...(f.value.right > f.total.left && f.total.top < f.value.bottom - 6 ? ['the rate runs into the total'] : []),
    ...(Math.abs(f.total.right - headRight) > 2 ? ['the total is not in line with the heading'] : []),
    ...(unitDrawn(f) && f.unit.right > f.clip.right + 0.5 ? ['the unit is cut'] : [])
  ]
}

async function look(o: Page): Promise<Look> {
  const { edge, heads, rows } = await measure(o)
  const head = heads.at(0) ?? { left: 0, right: 0, top: 0, bottom: 0 }
  return {
    above: rows.filter((r) => r.top < head.top).map((r) => r.id),
    below: rows.filter((r) => r.top >= head.top).map((r) => r.id),
    headings: heads.length,
    bad: rows.flatMap((r) => (r.figures ? faultsOf(r.figures, edge, head.right).map((f) => `${r.id}: ${f}`) : [])),
    units: rows.filter((r) => r.figures && unitDrawn(r.figures)).length,
    text: rows.map((r) => r.words.join(' '))
  }
}

async function stepSizes(app: ElectronApplication, o: Page): Promise<void> {
  for (const size of SIZES) {
    await resizeMainWindow(app, o, size)
    for (const textScale of TEXT) {
      await setConfig(o, { textScale })
      await o.waitForTimeout(250)
      const what = `${String(size.width)}x${String(size.height)} at ${String(textScale * 100)}%`
      const seen = await settle(() => look(o), (l) => l.bad.length === 0, { timeoutMs: 3_000 })
      check(`${what}: every rate and total is whole and in line, and no unit is cut`, seen.bad.length === 0 && seen.headings === 1, seen.bad.join('; '))
      if (size.width === 380 && textScale === 1) check('at the usual size every unit is drawn', seen.units === seen.below.length, `${String(seen.units)} of ${String(seen.below.length)}`)
      if (process.env.EQ_E2E_SHOTS && size.width < 380) await o.evaluate((h) => document.querySelector(h === 90 ? '[data-testid^="xp-row-mote-"]' : '[data-testid="xp-total-heading"]')?.scrollIntoView({ block: 'start' }), size.height)
      await shootWindow(app, o, `total-${String(size.width)}x${String(size.height)}-${String(textScale * 100)}`)
    }
  }
  await setConfig(o, { textScale: 1 })
  await resizeMainWindow(app, o, SIZES[0])
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  try {
    await page.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay('xp'))
    const o = await overlayWindow(app, 'xp')
    if (!check('the XP overlay opens', o !== null) || o === null) return
    await o.waitForSelector('[data-testid="xp-rows"]', { state: 'attached', timeout: 20_000 })
    play(log)
    await setConfig(o, { xpSlice: 'session' })
    await resizeMainWindow(app, o, SIZES[0])
    const seen = await settle(() => look(o), (l) => l.below.length >= 7, { timeoutMs: 30_000 })
    console.log(seen.text.join('\n'))
    check('the motes, fragments, Potency and coin stand under one Total heading', seen.headings === 1 && seen.below.length === 7 && seen.below.every((id) => /^(mote|fragment|coin)/.test(id)), JSON.stringify(seen))
    check('…and XP, AA and what is next stand above it', seen.above.join() === 'xp,aa,eta', seen.above.join())
    await stepSizes(app, o)
    await setConfig(o, { locked: true })
    const locked = await settle(() => look(o), (l) => l.bad.length === 0, { timeoutMs: 5_000 })
    check('a locked overlay shows the same', locked.headings === 1 && locked.text.join() === seen.text.join() && locked.bad.length === 0, locked.bad.join('; '))
    await shootWindow(app, o, 'total-locked')
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'xp-total-column')
    await close()
  }
  reportRun()
}

void main()

/**
 * HOW FAR A COLUMN DRAGS (owner, 2026-12-27: "Limit to width of the inner panel / window they don't need a width of the
 * entire screen ya know?", "Slightly less then the panel because they need to be able to find the edge to shrunk it").
 * One reading for every table with grips: a column pulled as far as it goes stops a little short of its panel, and its
 * grip is in view there without a sideways scroll by hand. The numbers are `dragMaxPx`'s (tests/columnResize.test.mts);
 * what needs a page is the panel, its scrollbar, the zoom and where the edge ends up.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { EDGE_ROOM_PX } from '../../src/renderer/src/lib/columnFit'
import { check, settle, sleep } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { shootWindow } from './windowShot.mjs'

/** One column's grip: the table and the column. */
interface Grip {
  table: string
  col: string
}

interface Reading {
  col: number
  /** the panel's visible width, its scrollbar not counted */
  pane: number
  /** px from the grip's right side to the panel's visible right side: under 0 is out of view */
  room: number
  /** px from the panel's visible left side to the grip's left side */
  left: number
}

function read(page: Page, g: Grip): Promise<Reading> {
  return page.evaluate(
    ([table, col]) => {
      const grip = document.querySelector(`${table} [data-resize-col="${col}"]`)
      let box = grip?.closest('table')?.parentElement ?? null
      while (box !== null && !/auto|scroll/.test(getComputedStyle(box).overflowX)) box = box.parentElement
      const cell = grip?.parentElement
      if (!grip || !cell || box === null) return { col: -1, pane: -1, room: -1, left: -1 }
      const style = getComputedStyle(box)
      const from = box.getBoundingClientRect().left + box.clientLeft
      const at = grip.getBoundingClientRect()
      return {
        col: cell.getBoundingClientRect().width,
        pane: box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        room: from + box.clientWidth - at.right,
        left: at.left - from
      }
    },
    [g.table, g.col]
  )
}

/** Drag a grip `dx` px in the page's own events, so the pointer is not stopped by the window's edge or moved by a zoom. */
async function pull(page: Page, g: Grip, dx: number): Promise<void> {
  await page.evaluate(
    ([table, col, by]) => {
      const grip = document.querySelector(`${String(table)} [data-resize-col="${String(col)}"]`)
      if (grip === null) return
      const x = grip.getBoundingClientRect().left + 4
      grip.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: x }))
      for (const part of [0.25, 0.5, 1]) document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x + Number(by) * part }))
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x + Number(by) }))
    },
    [g.table, g.col, dx]
  )
}

const atLimit = (r: Reading): boolean => Math.abs(r.col - (Math.floor(r.pane) - EDGE_ROOM_PX)) <= 1.5
const inView = (r: Reading): boolean => r.room >= -1 && r.left >= 0
const say = (r: Reading): string => `column ${r.col.toFixed(1)} in a ${r.pane.toFixed(1)} panel, grip ${r.room.toFixed(1)} from its right side`

/** Pull a column out as far as it goes: a little less than its panel, its grip in view. */
export async function expectDragLimit(page: Page, g: Grip, label: string): Promise<Reading> {
  await pull(page, g, 6000)
  const r = await settle(() => read(page, g), (v) => atLimit(v) && inView(v), { timeoutMs: 8_000 })
  check(`[${label}] a column dragged all the way stops a little short of its panel`, atLimit(r), say(r))
  check(`[${label}] …and its edge is in view to grab again`, inView(r), say(r))
  return r
}

const GEAR: Grip = { table: '[data-testid="gear-table"]', col: 'name' }
const GEAR_MOB: Grip = { table: '[data-testid="gear-table"]', col: 'mob' }

async function zoom(app: ElectronApplication, page: Page, factor: number): Promise<void> {
  const win = await app.browserWindow(page)
  await win.evaluate((w, f) => {
    w.webContents.setZoomFactor(f)
  }, factor)
  await sleep(500)
}

/**
 * THE GEAR TABLE, whose drag stopped at a maximum per kind (the Item at 280) until 2026-12-27: at 1280, narrowed to 900
 * (held there, the stored width kept), back, wide, and at a 150% text size. Then every column goes back to its fit.
 */
export async function stepGearDragLimit(app: ElectronApplication, page: Page): Promise<void> {
  const before = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
  const stored = (): Promise<number> => page.evaluate(() => (JSON.parse(localStorage.getItem('eq.gear.widths') ?? '{}') as { name?: number }).name ?? -1)
  await resizeMainWindow(app, page, { width: 1280, height: 860 })
  const at1280 = await expectDragLimit(page, GEAR, 'gear Item at 1280')
  await shootWindow(app, page, 'gear-column-at-limit-1280')
  const kept = await stored()

  await resizeMainWindow(app, page, { width: 900, height: 860 })
  const at900 = await settle(() => read(page, GEAR), atLimit, { timeoutMs: 8_000 })
  check('[gear Item at 900] a narrower window holds the drawn column to its own limit', atLimit(at900) && at900.col < at1280.col - 200, say(at900))
  check('[gear Item at 900] …with its edge in view', inView(at900), say(at900))
  await expectDragLimit(page, GEAR_MOB, 'gear Mob at 900')
  check('[gear Item at 900] …and the stored width is not touched, by another column\'s drag either', (await stored()) === kept, `${String(kept)} then ${String(await stored())}`)
  await resizeMainWindow(app, page, { width: 1280, height: 860 })
  const back = await settle(() => read(page, GEAR), (r) => Math.abs(r.col - at1280.col) <= 1.5, { timeoutMs: 8_000 })
  check('[gear Item at 1280] the width comes back with the room', Math.abs(back.col - at1280.col) <= 1.5, `${say(at1280)}; now ${say(back)}`)

  await resizeMainWindow(app, page, { width: 1900, height: 860 })
  // the table hears of the new panel a frame after the page is laid out at it
  await sleep(500)
  await expectDragLimit(page, GEAR, 'gear Item at 1900')
  await zoom(app, page, 1.5)
  await expectDragLimit(page, GEAR, 'gear Item at 1900, text size 150%')
  await zoom(app, page, 1)

  await page.dblclick(`${GEAR.table} [data-resize-col="name"]`, { modifiers: ['Alt'], timeout: 15_000 })
  const fit = await settle(() => page.getAttribute(GEAR.table, 'data-layout'), (m) => m === 'fit', { timeoutMs: 15_000 })
  check('Alt+double-click still hands every column back to its fit', fit === 'fit', String(fit))
  await resizeMainWindow(app, page, before)
}

/** Where a column's right edge is from its table's left side, px: a sideways scroll does not move it. */
const edgeAt = (page: Page, g: Grip): Promise<number> =>
  page.$eval(`${g.table} [data-resize-col="${g.col}"]`, (grip) => (grip.parentElement?.getBoundingClientRect().right ?? 0) - (grip.closest('table')?.getBoundingClientRect().left ?? 0))

/**
 * THE GRABBED EDGE STAYS UNDER THE MOUSE (owner, 2026-12-27: on the Loot tab "column resizing is..... weird"): every column
 * of a fitted table pulled out and in, its edge moving as far as the mouse each time.
 */
export async function expectEdgeFollows(page: Page, table: string, label: string): Promise<void> {
  const cols = await page.$$eval(`${table} [data-resize-col]`, (grips) => grips.map((g) => g.getAttribute('data-resize-col') ?? ''))
  check(`[${label}] every column has an edge to drag`, cols.length === (await page.$$eval(`${table} thead th`, (ths) => ths.length)), cols.join(' '))
  for (const col of cols) {
    const g: Grip = { table, col }
    for (const dx of [70, -40]) {
      const from = await edgeAt(page, g)
      await pull(page, g, dx)
      const moved = (await settle(() => edgeAt(page, g), (x) => Math.abs(x - from - dx) <= 1, { timeoutMs: 5_000 })) - from
      check(`[${label} ${col}] dragged ${String(dx)} px, its edge moves ${String(dx)} px`, Math.abs(moved - dx) <= 1, moved.toFixed(1))
    }
  }
}

/** A fitted table (lib/useColumnResize.tsx) on the page now: its first plain column pulled out, then put back. */
export async function expectFittedDragLimit(page: Page, table: string, label: string): Promise<void> {
  const root = `:is(${table})`
  const cols = await page.$$eval(`${root} [data-resize-col]`, (grips) => grips.map((g) => g.getAttribute('data-resize-col') ?? ''))
  const col = cols[cols.length - 1]
  if (col === undefined) {
    console.log(`  (${label}: no grips drawn)`)
    return
  }
  const g: Grip = { table: root, col }
  const before = await read(page, g)
  const pulled = await expectDragLimit(page, g, `${label} ${col}`)
  await page.$eval(`${root} [data-resize-col="${col}"]`, (el) => {
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
  })
  // Its fit, or less than it was drawn at: before the drag it may have held a share of the panel's spare room.
  const fits = (r: Reading): boolean => r.col > 0 && r.col <= before.col + 1.5 && r.col < pulled.col - 1.5
  const after = await settle(() => read(page, g), fits, { timeoutMs: 8_000 })
  check(`[${label} ${col}] a double-click puts it back to its fit`, fits(after), `${before.col.toFixed(1)}, dragged ${pulled.col.toFixed(1)}, then ${after.col.toFixed(1)}`)
}

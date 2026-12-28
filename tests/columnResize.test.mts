// THE DRAGGED COLUMN WIDTHS OF A FITTED TABLE (lib/columnResize.ts, lib/columnFit.ts `userBounds`; owner, 2026-12-17:
// "allow users to adjust column widths if they want to"). A drag sets one column between its header floor and a little
// less than the table's panel (2026-12-27: "Limit to width of the inner panel / window"), the grabbed edge follows the mouse and
// no other column changes; a double-click forgets the width; nothing stored is the fit, exactly. The measure is a stub (7px a character).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FIT_MAX_PX, FIT_MIN_PX, ALL_STATED, MUI_TABLE_METRICS, SORT_ARROW_PX, clampToBounds, dragBounds, dragMaxPx, fitColumns, headerFloorPx, userBounds, type FitColumn } from '../src/renderer/src/lib/columnFit'
import {
  RESIZE_STEP_PX,
  TABLE_WIDTH_KEYS,
  resetColumn,
  resizeColumn,
  sanitizeUserWidths,
  withUserWidth,
  withoutUserWidth,
  type ResizeTable
} from '../src/renderer/src/lib/columnResize'
import { fitTableSx } from '../src/renderer/src/lib/FitColGroup'

const measure = (text: string): number => text.length * 7

interface Row {
  name: string
  use: string
  n: number
}
const ROWS: Row[] = [{ name: 'Short Sword', use: 'Tradeskill, Quest', n: 3 }]
const COLS: FitColumn<Row>[] = [
  { id: 'name', label: 'Item', kind: 'name', sortable: true, cell: (r) => r.name },
  { id: 'use', label: 'Used for', kind: 'text', sortable: true, cell: (r) => r.use },
  { id: 'n', label: 'Count', kind: 'number', sortable: true, cell: (r) => String(r.n) }
]
/** the panel's visible width */
const PANE = 1000
const bounds = Object.fromEntries(COLS.map((c) => [c.id, userBounds(c, measure, MUI_TABLE_METRICS, PANE)]))
const LIMIT = dragMaxPx(PANE)
const TABLE: ResizeTable = { ids: ['name', 'use', 'n'], bounds }
/** the drawn table: the name has the room the others leave */
const DRAWN = { name: 720, use: 160, n: 120 }
/** where a column's right edge is drawn */
const edge = (w: Readonly<Record<string, number>>, id: string): number => TABLE.ids.slice(0, TABLE.ids.indexOf(id) + 1).reduce((a, c) => a + w[c], 0)

test('nothing stored is the fit, exactly', () => {
  assert.deepEqual(fitColumns(COLS, ROWS, measure, { user: null }), fitColumns(COLS, ROWS, measure))
  assert.equal(sanitizeUserWidths(null), null)
  assert.equal(sanitizeUserWidths({}), null)
})

test('a dragged width is held between the header floor and a little less than the panel, past the kind`s fit max', () => {
  const use = COLS[1]
  const b = userBounds(use, measure, MUI_TABLE_METRICS, PANE)
  assert.equal(b.max, LIMIT)
  assert.ok(LIMIT < PANE && LIMIT >= PANE - 40, 'slightly less than the panel, so the edge is there to grab')
  assert.ok(LIMIT > FIT_MAX_PX.text)
  assert.equal(b.min, Math.max(FIT_MIN_PX, Math.ceil(headerFloorPx(use, measure))))
  assert.equal(b.min, 8 * 7 + SORT_ARROW_PX + MUI_TABLE_METRICS.headPad)
  assert.equal(clampToBounds(5000, b), LIMIT)
  assert.equal(clampToBounds(3, b), b.min)
  assert.equal(clampToBounds(500.4, b), 500)
  // and fitColumns states the stored width inside those bounds, the total its sum
  const fit = fitColumns(COLS, ROWS, measure, { user: { use: 600, n: 1 }, pane: PANE })
  assert.equal(fit.widths.use, 600)
  assert.equal(fit.widths.n, userBounds(COLS[2], measure).min)
  assert.equal(fit.total, fit.widths.name + 600 + fit.widths.n)
  // the header floor wins over a panel narrower than it, and an unmeasured panel holds nothing
  assert.deepEqual(dragBounds(90, 60), { min: 90, max: 90 })
  assert.equal(clampToBounds(5000, dragBounds(90, 0)), 5000)
  // the fit the app chooses does not grow with the panel
  const long = [{ ...ROWS[0], use: 'x'.repeat(400) }]
  assert.equal(fitColumns(COLS, long, measure, { user: { n: 80 }, pane: 3000 }).widths.use, FIT_MAX_PX.text)
})

test('after a drag of N px the grabbed edge has moved N px, on every column, and no other column changed', () => {
  for (const id of TABLE.ids) {
    for (const dx of [60, -30, RESIZE_STEP_PX]) {
      const user = resizeColumn(null, TABLE, { id, dx, start: DRAWN })
      const fit = fitColumns(COLS, ROWS, measure, { user, pane: PANE })
      assert.equal(edge(fit.widths, id) - edge(DRAWN, id), dx, `${id} by ${String(dx)}`)
      assert.deepEqual({ ...fit.widths, [id]: 0 }, { ...DRAWN, [id]: 0 })
      // the table is exactly its columns, so the browser shares no room out among them
      assert.equal(fit.pixels, true)
      assert.equal(fitTableSx(fit).width, 1000 + dx)
    }
  }
  assert.equal(fitTableSx(fitColumns(COLS, ROWS, measure)).width, '100%')
})

test('a second drag starts from the first, and a drag stops at the bounds', () => {
  const after = resizeColumn(null, TABLE, { id: 'use', dx: 140, start: DRAWN })
  assert.deepEqual(after, { [ALL_STATED]: 1, name: 720, use: 300, n: 120 })
  assert.deepEqual(resizeColumn(after, TABLE, { id: 'n', dx: -RESIZE_STEP_PX, start: { ...DRAWN, use: 300 } }), { ...after, n: 112 })
  assert.equal(resizeColumn(null, TABLE, { id: 'use', dx: 5000, start: DRAWN })?.use, LIMIT)
  assert.equal(resizeColumn(null, TABLE, { id: 'use', dx: -5000, start: DRAWN })?.use, bounds.use.min)
  assert.equal(resizeColumn(null, TABLE, { id: 'name', dx: -5000, start: DRAWN })?.name, bounds.name.min)
  assert.equal(resizeColumn(null, TABLE, { id: 'gone', dx: 5, start: DRAWN }), null)
})

test('widths stored before every drag gave all of them one: kept, with the flex column filling the panel until the next drag', () => {
  const old = { use: 300 }
  assert.equal(fitColumns(COLS, ROWS, measure, { user: old, pane: PANE }).pixels, undefined)
  assert.deepEqual(resizeColumn(old, TABLE, { id: 'n', dx: 10, start: { name: 580, use: 300, n: 120 } }), { [ALL_STATED]: 1, name: 580, use: 300, n: 130 })
})

test('a panel made narrower holds the drawn width; the stored one stays and comes back', () => {
  const user = { [ALL_STATED]: 1, name: 120, use: 800, n: 90 }
  const at = (pane: number): number => fitColumns(COLS, ROWS, measure, { user, pane }).widths.use
  assert.equal(at(1000), 800)
  assert.equal(at(500), dragMaxPx(500))
  assert.equal(at(1000), 800)
  // in the narrow panel: a press or a pull further out keeps 800, pulling it in stores the new width
  const small: ResizeTable = { ...TABLE, bounds: Object.fromEntries(COLS.map((c) => [c.id, userBounds(c, measure, MUI_TABLE_METRICS, 500)])) }
  const start = { use: at(500), n: 90, name: 120 }
  assert.deepEqual(resizeColumn(user, small, { id: 'use', dx: 0, start }), user)
  assert.deepEqual(resizeColumn(user, small, { id: 'use', dx: 60, start }), user)
  assert.deepEqual(resizeColumn(user, small, { id: 'use', dx: -60, start }), { ...user, use: dragMaxPx(500) - 60 })
  // and another column's drag leaves it alone
  assert.deepEqual(resizeColumn(user, small, { id: 'n', dx: 10, start }), { ...user, n: 100 })
})

test('a double-click forgets its column`s width; the last one forgotten stores nothing', () => {
  assert.deepEqual(resetColumn({ use: 400, n: 90 }, 'n'), { use: 400 })
  assert.equal(resetColumn({ use: 400 }, 'use'), null)
  assert.equal(resetColumn({ [ALL_STATED]: 1, use: 400 }, 'use'), null)
  assert.equal(resetColumn(null, 'use'), null)
  assert.equal(withoutUserWidth({ n: 1 }, 'use')?.n, 1)
  assert.deepEqual(withUserWidth(null, 'use', 200.6), { use: 201 })
})

test('a stored map is read defensively', () => {
  assert.deepEqual(sanitizeUserWidths({ use: 300.4, n: 'wide', name: -4, zone: Number.NaN, kinds: 0 }), { use: 300 })
  assert.equal(sanitizeUserWidths([300]), null)
  assert.equal(sanitizeUserWidths('300'), null)
})

test('one key per table, none shared, none the Gear table`s', () => {
  const keys = Object.values(TABLE_WIDTH_KEYS)
  assert.equal(new Set(keys).size, keys.length)
  for (const k of keys) assert.match(k, /^eq\.[a-z.]+\.widths$/i)
  assert.ok(!keys.includes('eq.gear.widths' as never))
})

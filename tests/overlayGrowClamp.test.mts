// overlayGrowClamp.test.mts — item 8, plan U9: an overlay that fits its content can grow UP (its bottom
// edge kept), and a window dragged off a screen is put back in WHOLE pixels at a fractional display
// scale, never a pixel off the edge and never a pixel wider than it was.
//
// The display numbers are real Windows ones: a 2560x1440 panel at 175% is 1462.857 x 822.857 DIP, its
// 48 px taskbar leaves a work area 795.429 DIP tall; a 1920x1080 panel at 100% beside it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampInto, fitToDisplays, type DisplayArea, type Rect } from '../src/main/displayFit'
import { grownOverlayRect, overlayGrowOf, placedOverlayBounds, storedGrowBounds } from '../src/main/overlayLayout'

const S175 = 1.75
const panel175 = (x: number): DisplayArea => ({
  bounds: { x, y: 0, width: 2560 / S175, height: 1440 / S175 },
  workArea: { x, y: 0, width: 2560 / S175, height: (1440 - 48) / S175 }
})
const panel100 = (x: number): DisplayArea => ({
  bounds: { x, y: 0, width: 1920, height: 1080 },
  workArea: { x, y: 0, width: 1920, height: 1040 }
})

/** Where Windows draws a DIP rectangle on a panel at `scale` whose left DIP edge is `originX`: physical pixels. */
function physical(r: Rect, scale: number, originX: number): { left: number; right: number; top: number; bottom: number } {
  return {
    left: Math.round((r.x - originX) * scale),
    right: Math.round((r.x - originX + r.width) * scale),
    top: Math.round(r.y * scale),
    bottom: Math.round((r.y + r.height) * scale)
  }
}

const whole = (r: Rect): boolean => [r.x, r.y, r.width, r.height].every(Number.isInteger)

test('a window dragged off the right of a 175% panel comes back inside it, its size kept', () => {
  const d = panel175(0)
  const fit = fitToDisplays({ x: 1300.4, y: 200, width: 300, height: 120 }, [d])
  assert.deepEqual(fit, { x: 1162, y: 200, width: 300, height: 120 })
  assert.ok(fit !== null && whole(fit))
  const p = physical(fit, S175, 0)
  assert.ok(p.right <= 2560 && p.left >= 0, `physical ${JSON.stringify(p)}`)
})

test('a window wider than a fractional area takes the area\'s whole width rounded down, never a pixel over', () => {
  const area = panel175(0).bounds
  const r = clampInto({ x: -20, y: 10, width: 1500, height: 100 }, area)
  assert.deepEqual(r, { x: 0, y: 10, width: 1462, height: 100 })
  assert.ok(physical(r, S175, 0).right <= 2560)
  // the old clamp kept 1462.857 wide: 2560.25 physical, a quarter pixel off, and a width that crept on the next round trip
  assert.ok(Math.round(1462.857 * S175) > 2559)
})

test('clamping is stable: a clamped window clamped again does not move or grow', () => {
  const area = panel175(0).bounds
  const once = clampInto({ x: 1400.6, y: 790.2, width: 250.4, height: 90.6 }, area)
  assert.ok(whole(once))
  assert.deepEqual(clampInto(once, area), once)
  assert.deepEqual(once, { x: 1212, y: 731, width: 250, height: 91 })
})

test('two panels side by side: a header dragged above the top of the right one is put back on it', () => {
  const displays = [panel100(0), panel175(1920)]
  const fit = fitToDisplays({ x: 2400, y: -30, width: 380, height: 200 }, displays)
  assert.deepEqual(fit, { x: 2400, y: 0, width: 380, height: 200 })
})

test('a panel at negative coordinates: a window off its left edge comes back on, in whole pixels', () => {
  const left = panel175(-2560 / S175)
  const displays = [left, panel100(0)]
  const fit = fitToDisplays({ x: -1600.5, y: 100, width: 300, height: 150 }, displays)
  assert.ok(fit !== null)
  assert.deepEqual(fit, { x: -1462, y: 100, width: 300, height: 150 })
  const p = physical(fit, S175, left.bounds.x)
  assert.ok(p.left >= 0, `physical ${JSON.stringify(p)}`)
})

test('the launch rules still hold after a drag: fully on screen, or parked over the bottom within the slack, is untouched', () => {
  const d = panel175(0)
  const on = { x: 100, y: 100, width: 300, height: 120 }
  assert.equal(fitToDisplays(on, [d]), on, 'the same object: nothing moves')
  const parked = { x: 100, y: 740, width: 300, height: 120 } // 37 DIP past the bottom edge
  assert.equal(fitToDisplays(parked, [d]), parked)
})

const work: Rect = { x: 0, y: 0, width: 1920, height: 1040 }

test('growing down keeps the top edge (today\'s rule)', () => {
  const b = { x: 700, y: 12, width: 520, height: 140 }
  assert.deepEqual(grownOverlayRect(b, 300, work, { floor: 60, grow: 'down' }), { ...b, height: 300 })
})

test('growing up keeps the bottom edge, and a card taller than the room above shrinks', () => {
  const b = { x: 700, y: 900, width: 520, height: 100 } // bottom at 1000
  assert.deepEqual(grownOverlayRect(b, 260.4, work, { floor: 60, grow: 'up' }), { x: 700, y: 740, width: 520, height: 260 })
  assert.deepEqual(grownOverlayRect(b, 40, work, { floor: 60, grow: 'up' }), { x: 700, y: 940, width: 520, height: 60 }, 'the floor')
  const low = { x: 0, y: 200, width: 400, height: 100 } // bottom at 300: 300 of room above
  assert.deepEqual(grownOverlayRect(low, 900, work, { floor: 60, grow: 'up' }), { x: 0, y: 0, width: 400, height: 300 })
})

test('the stored spot of a window growing up is its placeholder hung from the live bottom edge, and re-placing reads it back', () => {
  const live = { x: 700, y: 740, width: 520, height: 260 } // bottom 1000
  const stored = storedGrowBounds({ ...live, height: 140 }, live, 'up')
  assert.deepEqual(stored, { x: 700, y: 860, width: 520, height: 140 })
  assert.deepEqual(placedOverlayBounds('conCard', stored, 260, 'up'), live)
  assert.deepEqual(storedGrowBounds({ ...live, height: 140 }, live, 'down'), { ...live, height: 140 })
  assert.deepEqual(placedOverlayBounds('conCard', stored, 260, 'down'), { ...stored, height: 260 })
})

test('only a fit kind grows up, and only from a stored "up"', () => {
  assert.equal(overlayGrowOf('conCard', 'up'), 'up')
  assert.equal(overlayGrowOf('statLine', 'up'), 'up')
  assert.equal(overlayGrowOf('statLine', 'down'), 'down')
  assert.equal(overlayGrowOf('statLine', undefined), 'down')
  assert.equal(overlayGrowOf('fight', 'up'), 'down', 'a meter does not fit its height')
})

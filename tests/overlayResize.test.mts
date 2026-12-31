// Issue #49: overlays on the Linux beta could not be resized by their borders (shared/overlayResize.ts), and Electron
// sends 'moved' / 'resized' on Windows and Mac only, so where the player left one was never saved (overlayBounds.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BrowserWindow } from 'electron'
import { gripMovesOrigin, overlayResized, readOverlayResizeStep } from '../src/shared/overlayResize'
import { overlayResizer, stepOverlayResize } from '../src/main/overlayResize'
import { overlayResizes, overlaySizeLimits } from '../src/main/overlayLayout'

const FROM = { x: 100, y: 100, width: 300, height: 200 }
const LIM = { min: [180, 90], max: [720, 820] }

test('the edge dragged moves, the opposite one stays', () => {
  assert.deepEqual(overlayResized(FROM, 'se', { dx: 20, dy: 30 }, LIM), { x: 100, y: 100, width: 320, height: 230 })
  assert.deepEqual(overlayResized(FROM, 'nw', { dx: 20, dy: 30 }, LIM), { x: 120, y: 130, width: 280, height: 170 })
  assert.deepEqual(overlayResized(FROM, 'e', { dx: 20, dy: 30 }, LIM), { x: 100, y: 100, width: 320, height: 200 })
})

test('a header drag moves the window at its size', () => {
  assert.deepEqual(overlayResized(FROM, 'move', { dx: 20.4, dy: -30 }, LIM), { x: 120, y: 70, width: 300, height: 200 })
})

test('at the size limits the opposite edge still stays; a limit of 0 is none', () => {
  assert.deepEqual(overlayResized(FROM, 'nw', { dx: 900, dy: 900 }, LIM), { x: 220, y: 210, width: 180, height: 90 })
  assert.equal(overlayResized(FROM, 'e', { dx: 900, dy: 0 }, LIM).width, 720)
  assert.equal(overlayResized(FROM, 'e', { dx: 900, dy: 0 }, { min: [180, 90], max: [0, 0] }).width, 1200)
})

test('a message that is not a resize step is dropped', () => {
  assert.equal(readOverlayResizeStep(null), null)
  assert.equal(readOverlayResizeStep({ phase: 'start', edge: 'x' }), null)
  assert.equal(readOverlayResizeStep({ phase: 'move', dx: Number.NaN, dy: 1 }), null)
  assert.deepEqual(readOverlayResizeStep({ phase: 'start', edge: 'se' }), { phase: 'start', edge: 'se' })
})

/** A window that moves itself: Electron calls it not resizable, and its size its limit. */
function selfMovedWindow(): { w: BrowserWindow; at: () => typeof FROM } {
  let at = { ...FROM }
  const w = {
    isDestroyed: () => false,
    isResizable: () => false,
    getMinimumSize: () => [at.width, at.height],
    getMaximumSize: () => [at.width, at.height],
    getBounds: () => at,
    setBounds: (to: typeof FROM) => (at = to)
  }
  return { w: w as unknown as BrowserWindow, at: () => at }
}

test('a window Electron calls not resizable still resizes, to its own limits', () => {
  const { w, at } = selfMovedWindow()
  stepOverlayResize(w, 'fight', false, { phase: 'start', edge: 'e' })
  stepOverlayResize(w, 'fight', false, { phase: 'move', dx: 900, dy: 0 })
  assert.equal(at().width, overlaySizeLimits('fight').max[0])
  stepOverlayResize(w, 'fight', false, { phase: 'end' })
  stepOverlayResize(w, 'fight', false, { phase: 'move', dx: 5, dy: 0 })
  assert.equal(at().width, overlaySizeLimits('fight').max[0], 'let go, it stays')
})

test('the toast moves and never resizes; a locked overlay does neither', () => {
  assert.equal(overlayResizes('toast'), false)
  const toast = selfMovedWindow()
  stepOverlayResize(toast.w, 'toast', false, { phase: 'start', edge: 'e' })
  stepOverlayResize(toast.w, 'toast', false, { phase: 'move', dx: 50, dy: 0 })
  assert.deepEqual(toast.at(), FROM)
  stepOverlayResize(toast.w, 'toast', false, { phase: 'start', edge: 'move' })
  stepOverlayResize(toast.w, 'toast', false, { phase: 'move', dx: 50, dy: 0 })
  assert.equal(toast.at().x, 150)
  const locked = selfMovedWindow()
  stepOverlayResize(locked.w, 'fight', true, { phase: 'start', edge: 'move' })
  stepOverlayResize(locked.w, 'fight', true, { phase: 'move', dx: 50, dy: 0 })
  assert.deepEqual(locked.at(), FROM)
})

// Native Wayland: `setBounds` changes a window's size and never its place, so the top and left edges would pull the wrong side.
test('where a window cannot place itself, only the right and bottom edges resize it', () => {
  const step = overlayResizer(() => false)
  assert.deepEqual(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'move'].filter((e) => !gripMovesOrigin(e as 'n')), ['s', 'e', 'se'])
  for (const edge of ['w', 'n', 'nw', 'ne', 'sw', 'move']) {
    const { w, at } = selfMovedWindow()
    step(w, 'fight', false, { phase: 'start', edge })
    step(w, 'fight', false, { phase: 'move', dx: -40, dy: -40 })
    assert.deepEqual(at(), FROM, `${edge} is refused`)
  }
  const { w, at } = selfMovedWindow()
  step(w, 'fight', false, { phase: 'start', edge: 'se' })
  step(w, 'fight', false, { phase: 'move', dx: 40, dy: 30 })
  assert.deepEqual(at(), { ...FROM, width: 340, height: 230 })
  // a refused start also ends the drag before it: its moves must not go on resizing
  step(w, 'fight', false, { phase: 'start', edge: 'w' })
  step(w, 'fight', false, { phase: 'move', dx: 90, dy: 90 })
  assert.deepEqual(at(), { ...FROM, width: 340, height: 230 })
})

test('where a window can place itself, every edge and the header still work', () => {
  const step = overlayResizer(() => true)
  const { w, at } = selfMovedWindow()
  step(w, 'fight', false, { phase: 'start', edge: 'nw' })
  step(w, 'fight', false, { phase: 'move', dx: -20, dy: -10 })
  assert.deepEqual(at(), { x: 80, y: 90, width: 320, height: 210 })
  step(w, 'fight', false, { phase: 'start', edge: 'move' })
  step(w, 'fight', false, { phase: 'move', dx: 5, dy: 5 })
  assert.deepEqual(at(), { x: 85, y: 95, width: 320, height: 210 })
})

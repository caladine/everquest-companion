// The cursor ring's disposition and the clock its gate runs on (AGENTS.md, JOS-120;
// `ringDisposition` and `watcherCadence` in src/main/presenceProtocol.ts). A hidden window paints
// nothing, so a park sent after `hide()` is never drawn and the halo comes back at the stale spot
// on `show()`: the twitch on every click. The fix is a state of its own: with the game still in
// front and no pointer to ring (mouselook, a held button), the ring PARKS and its window stays
// visible; only when the game loses the screen does the window come off it.
//
// Run: `npm test`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FOREGROUND_EVERY_TICKS, WATCHER_TICK_MS, ringDisposition, watcherCadence } from '../src/main/presenceProtocol.ts'

const RUNNING = { enabled: true, hasBounds: true, active: true, focused: true }

test('every arm of the ring disposition', () => {
  assert.equal(ringDisposition({ ...RUNNING, enabled: false }), 'off')
  assert.equal(ringDisposition({ ...RUNNING, hasBounds: false }), 'suspended', 'no EQ window seen yet')
  assert.equal(ringDisposition(RUNNING), 'run')
  // An active ring runs whatever the focus says: `active` already holds the focus rule.
  assert.equal(ringDisposition({ ...RUNNING, focused: false }), 'run')
})

test('a click or mouselook in the game parks the ring and never hides it (JOS-120)', () => {
  assert.equal(ringDisposition({ ...RUNNING, active: false, focused: true }), 'parked')
})

test('the game losing the screen takes the ring window off it', () => {
  // A pointer hidden by another app while EverQuest is behind it is the same answer: focus is
  // asked on its own, never inferred from `active`.
  assert.equal(ringDisposition({ ...RUNNING, active: false, focused: false }), 'idle')
})

test('the ring\'s gate is read on the fast tick, not the ~160 ms foreground scan', () => {
  // With the ring on, the worker reads the pointer's visibility every tick (presenceWorker.ts
  // `tick`): the gate that stops the ring on a hidden pointer runs at the platform's floor, and
  // the foreground scan rides every tenth tick of the same clock.
  const ring = watcherCadence(true)
  assert.equal(ring.tickMs, WATCHER_TICK_MS)
  assert.equal(ring.foregroundEveryTicks, FOREGROUND_EVERY_TICKS)
  // Ring off, no pin: one coarse tick that is the foreground scan itself.
  const coarse = watcherCadence(false)
  assert.equal(coarse.foregroundEveryTicks, 1)
  assert.ok(coarse.tickMs >= 100, `ring off is the coarse loop (${coarse.tickMs} ms)`)
})

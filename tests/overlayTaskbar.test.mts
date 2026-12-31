// Electron's `skipTaskbar` does nothing on Linux, so an overlay the window manager manages is asked off the taskbar and
// the pager through the X server (src/main/overlayTaskbar.ts). scripts/community/linux-smoke.mts asks KDE's own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TASKBAR_TRIES, askOffTaskbar, stateHolds } from '../src/main/overlayTaskbar'
import type { X11Client } from '../src/main/x11Client'

const ATOMS: Record<string, number> = { _NET_WM_STATE: 10, _NET_WM_STATE_SKIP_TASKBAR: 11, _NET_WM_STATE_SKIP_PAGER: 12, _NET_WM_STATE_ABOVE: 13 }

function atoms(...ids: number[]): Buffer {
  const out = Buffer.alloc(ids.length * 4)
  ids.forEach((id, i) => out.writeUInt32LE(id, i * 4))
  return out
}

/** A window manager that takes the ask at the `takesAt`th time (never, for 0), and keeps the states the window had. */
function server(takesAt: number, known: Record<string, number> = ATOMS): { x: X11Client; asks: { window: number; type: number; states: number[] }[] } {
  const asks: { window: number; type: number; states: number[] }[] = []
  const none = (): Promise<null> => Promise.resolve(null)
  const x: X11Client = {
    root: 1,
    alive: () => true,
    atom: (name) => Promise.resolve(known[name] ?? 0),
    property: () => Promise.resolve({ format: 32, value: takesAt > 0 && asks.length >= takesAt ? atoms(13, ...asks[0].states) : atoms(13) }),
    bounds: none,
    pointer: none,
    cursorDrawn: none,
    deleteProperty: () => Promise.resolve(),
    hasExtension: () => Promise.resolve(false),
    focus: () => Promise.resolve(),
    addState: (window, type, states) => {
      asks.push({ window, type, states: [...states] })
      return Promise.resolve()
    },
    shape: none,
    close: () => undefined
  }
  return { x, asks }
}
const noWait = (): Promise<void> => Promise.resolve()

test('a state value holds atoms as 32-bit numbers', () => {
  assert.equal(stateHolds(atoms(13, 11, 12), [11, 12]), true)
  assert.equal(stateHolds(atoms(13, 11), [11, 12]), false)
  assert.equal(stateHolds(undefined, [11]), false)
  assert.equal(stateHolds(Buffer.from([11, 0, 0]), [11]), false, 'a torn value')
})

test('the window manager is asked once when it takes the ask', async () => {
  const { x, asks } = server(1)
  assert.equal(await askOffTaskbar(x, 0x400005, noWait), true)
  assert.deepEqual(asks, [{ window: 0x400005, type: 10, states: [11, 12] }])
})

test('an ask that came before the window was managed is made again', async () => {
  const { x, asks } = server(3)
  assert.equal(await askOffTaskbar(x, 5, noWait), true)
  assert.equal(asks.length, 3)
})

test('a window manager that never takes it is asked a few times and left alone', async () => {
  const { x, asks } = server(0)
  assert.equal(await askOffTaskbar(x, 5, noWait), false)
  assert.equal(asks.length, TASKBAR_TRIES)
})

test('a server that does not know the states is not asked', async () => {
  const { x, asks } = server(1, { _NET_WM_STATE: 10 })
  assert.equal(await askOffTaskbar(x, 5, noWait), false)
  assert.equal(asks.length, 0)
})

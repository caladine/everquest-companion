// A LOCKED OVERLAY'S LOCK TAKES THE MOUSE BY ITSELF ON LINUX UNDER X11 (issue #62; src/main/overlayInputShape.ts).
//
// The real modules run here against a stand-in X server that keeps each window's input shape and tells of every change, as
// SHAPE does, and against a window that puts Electron's own shape on it. The bytes on the wire are x11Client.test.mts's.

import { test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { registerHooks } from 'node:module'
import type { BrowserWindow, Rectangle } from 'electron'
import type { OverlayKind } from '../src/shared/types'
import type { X11Client, XPointer, XRect, XShapeEvents } from '../src/main/x11Client'

/** What the stand-ins for the app's own modules answer from. */
interface Desk {
  kind: OverlayKind
  window: BrowserWindow | null
  locked: boolean
  /** The overlay holds the mouse over its whole window (`overlayHasMouse`). */
  has: boolean | null
  parked: boolean
  scale: number
  broken: boolean
  connect: () => Promise<X11Client | null>
}
const desk: Desk = { kind: 'fight', window: null, locked: true, has: false, parked: false, scale: 1, broken: false, connect: () => Promise.resolve(null) }
;(globalThis as { __eqcDesk?: Desk }).__eqcDesk = desk

const D = 'const desk = globalThis.__eqcDesk;'
const STUBS: Record<string, string> = {
  electron: 'module.exports = {}',
  './errorLog': 'module.exports = { logError: () => {}, logInfo: () => {} }',
  './presence': 'module.exports = { clearHoverZones: () => {}, setHoverZones: () => {}, subscribeHoverTransitions: () => () => {} }',
  './screenPixels': `${D} module.exports = { dipToPhysical: (r) => ({ x: Math.round(r.x * desk.scale), y: Math.round(r.y * desk.scale), width: Math.round(r.width * desk.scale), height: Math.round(r.height * desk.scale) }) }`,
  './store': `${D} module.exports = { getOverlayConfig: () => { if (desk.broken) throw new Error('store'); return { locked: desk.locked } } }`,
  './storeOverlayTextSize': 'module.exports = { getOverlayTextSize: () => ({ shared: 1, independent: false }) }',
  './windows': `${D} module.exports = {
    getOverlayWindow: (k) => (k === desk.kind ? desk.window : null), overlayHasMouse: () => desk.has, overlaysParked: () => desk.parked,
    overlayStripIdle: () => false, setOverlayIgnoreMouse: () => {} }`
}
registerHooks({
  resolve: (spec, ctx, next) => (spec in STUBS ? { url: `eqc-stub:${spec}`, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) =>
    url.startsWith('eqc-stub:') ? { format: 'commonjs', shortCircuit: true, source: STUBS[url.slice('eqc-stub:'.length)] } : next(url, ctx)
})

const real = { platform: process.platform, argv: process.argv }
Object.defineProperty(process, 'platform', { value: 'linux' })
process.argv = [...real.argv, '--ozone-platform=x11']
process.once('exit', () => Object.defineProperty(process, 'platform', { value: real.platform }))

const { InputShaper, SHAPE_RETRY_MS, lockTakesMouse, overlayInput } = await import('../src/main/overlayInputShape')
const { refreshOverlayInput, setOverlayMarkZones } = await import('../src/main/overlayHover')
const { hotZoneStyle, overlayHotZones, overlayLockZone } = await import('../src/main/overlayHotZone')
const { inLockBox, overlayLockBox } = await import('../src/shared/overlayLockBox')
const { linuxPresence } = await import('../src/main/presenceLinux')
const { encodeHoverZones } = await import('../src/main/presenceProtocol')
const { OVERLAY_KINDS } = await import('../src/shared/types')

type Shape = XRect | 'nowhere' | 'whole'
/** What Electron's `setIgnoreMouseEvents(true)` leaves. */
const PIXEL: XRect = { x: 0, y: 0, width: 1, height: 1 }
const LOCK: XRect = { x: 200, y: 4, width: 28, height: 28 }

/** An X server with SHAPE: it keeps each window's input shape, and tells every change of a watched one a moment later. */
class Server {
  readonly shapes = new Map<number, Shape>()
  /** How often OUR client set one. */
  ours = 0
  connects = 0
  up = true
  hasShape = true
  pointer: XPointer | null = { x: 5, y: 5 }
  private readonly watched = new Set<number>()
  private events: XShapeEvents | null = null

  readonly connect = (): Promise<X11Client | null> => {
    this.connects += 1
    if (!this.up) return Promise.resolve(null)
    const none = (): Promise<null> => Promise.resolve(null)
    let alive = true
    return Promise.resolve({
      root: 1,
      alive: () => alive && this.up,
      atom: () => Promise.resolve(0),
      property: none,
      bounds: none,
      pointer: () => Promise.resolve(this.pointer),
      cursorDrawn: () => Promise.resolve(true),
      focus: () => Promise.resolve(),
      addState: () => Promise.resolve(),
      shape: (events) => {
        if (!this.hasShape) return Promise.resolve(null)
        this.events = events
        const mine = (window: number, shape: Shape): void => {
          this.ours += 1
          this.put(window, shape)
        }
        return Promise.resolve({
          watch: (window: number) => void this.watched.add(window),
          takeMouseIn: mine,
          takeMouse: (window: number) => mine(window, 'whole')
        })
      },
      close: () => (alive = false)
    })
  }

  /** Set a shape, as anybody may. */
  put(window: number, shape: Shape): void {
    this.shapes.set(window, shape)
    const box = shape === 'whole' ? null : shape === 'nowhere' ? { x: 0, y: 0, width: 0, height: 0 } : shape
    const { events } = this
    if (this.watched.has(window)) queueMicrotask(() => events?.changed(window, box))
  }

  /** The connection goes away, and with it who was watched. */
  drop(): void {
    this.up = false
    this.watched.clear()
    this.events?.ended()
    this.events = null
  }
}

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

test('the lock is shaped again after Electron and after anyone else, and our own change starts nothing', async () => {
  const s = new Server()
  const shaper = new InputShaper(s.connect, () => undefined)
  s.put(7, PIXEL)
  shaper.set(7, LOCK)
  await settle()
  assert.deepEqual(s.shapes.get(7), LOCK)
  assert.equal(s.ours, 1, 'told of our own change, and left it at that')

  s.put(7, PIXEL) // setIgnoreMouseEvents(true) once more
  shaper.set(7, LOCK)
  await settle()
  assert.deepEqual(s.shapes.get(7), LOCK)

  for (const other of [PIXEL, 'whole', 'nowhere'] as const) {
    const before = s.ours
    s.put(7, other) // nobody told us
    await settle()
    assert.deepEqual(s.shapes.get(7), LOCK, String(other))
    assert.equal(s.ours, before + 1, 'once')
  }
})

test('a window not seen takes no click at all, not even Electron\'s one pixel', async () => {
  const s = new Server()
  const shaper = new InputShaper(s.connect, () => undefined)
  shaper.set(7, LOCK)
  shaper.set(7, 'nowhere')
  await settle()
  assert.equal(s.shapes.get(7), 'nowhere')
  s.put(7, 'whole') // a raw hide and show gave the whole window the mouse
  await settle()
  assert.equal(s.shapes.get(7), 'nowhere')
  const { ours } = s
  await settle()
  assert.equal(s.ours, ours)
})

test('a window that holds the mouse is given back whole, and Electron\'s changes to it are left alone', async () => {
  const s = new Server()
  const shaper = new InputShaper(s.connect, () => undefined)
  shaper.set(7, LOCK)
  await settle()
  shaper.set(7, 'whole')
  await settle()
  assert.equal(s.shapes.get(7), 'whole')
  const { ours } = s
  s.put(7, PIXEL)
  shaper.set(7, 'whole')
  await settle()
  assert.deepEqual(s.shapes.get(7), PIXEL)
  assert.equal(s.ours, ours)
})

test('an overlay never locked asks for no connection, and a closed one is not touched again', async () => {
  const s = new Server()
  const shaper = new InputShaper(s.connect, () => undefined)
  shaper.set(7, 'whole')
  await settle()
  assert.equal(s.connects, 0)
  shaper.set(7, LOCK)
  await settle()
  shaper.forget(7)
  s.put(7, PIXEL)
  await settle()
  assert.deepEqual(s.shapes.get(7), PIXEL)
})

test('with no SHAPE nothing is set, and it is not asked for again', async () => {
  const s = new Server()
  s.hasShape = false
  s.put(7, PIXEL)
  const shaper = new InputShaper(s.connect, () => undefined)
  shaper.set(7, LOCK)
  await settle()
  shaper.set(7, LOCK)
  await settle()
  assert.deepEqual(s.shapes.get(7), PIXEL)
  assert.equal(s.connects, 1)
  assert.equal(shaper.lostSince()(), false, 'nothing is known of the pointer')
})

test('a refused or lost connection is asked for again after a wait, and the locks are shaped then', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const s = new Server()
    s.up = false
    s.put(7, PIXEL)
    const shaper = new InputShaper(s.connect, () => undefined)
    shaper.set(7, LOCK)
    await settle()
    shaper.set(7, LOCK)
    await settle()
    assert.equal(s.connects, 1, 'not at every call')
    assert.deepEqual(s.shapes.get(7), PIXEL)
    s.up = true
    mock.timers.tick(SHAPE_RETRY_MS)
    await settle()
    assert.deepEqual(s.shapes.get(7), LOCK)

    s.drop()
    s.put(7, PIXEL)
    await settle()
    assert.deepEqual(s.shapes.get(7), PIXEL, 'click-through meanwhile')
    s.up = true
    mock.timers.tick(SHAPE_RETRY_MS)
    await settle()
    assert.deepEqual(s.shapes.get(7), LOCK)
  } finally {
    mock.timers.reset()
  }
})

test('the watch of a window holding the mouse hears of a pointer that is over no X11 window', async () => {
  const s = new Server()
  const shaper = new InputShaper(s.connect, () => undefined)
  shaper.set(7, LOCK)
  await settle()
  const lost = shaper.lostSince()
  assert.equal(lost(), false)
  await settle()
  assert.equal(lost(), false)
  await settle()
  s.pointer = { x: 210, y: 10, lost: true } // its last place is still in the lock
  lost()
  await settle()
  assert.equal(lost(), true)
  assert.equal(shaper.lostSince()(), false, 'the next watch starts without the old answer')
})

// ---------------------------------------------------------------- the part, and the overlay's states

const WINDOW: Rectangle = { x: 1920, y: 300, width: 380, height: 320 }

test('the lock\'s part lies in the zone a hover takes the mouse in, at any size and zoom; a card resting locked has none', () => {
  const sizes = [WINDOW, { x: 10, y: 20, width: 140, height: 90 }, { x: 10, y: 20, width: 180, height: 26 }]
  const cases = OVERLAY_KINDS.flatMap((kind) => sizes.flatMap((bounds) => [0.8, 1, 1.5].map((zoom) => ({ kind, bounds, zoom }))))
  for (const { kind, bounds, zoom } of cases) {
    const lock = overlayLockZone(kind, bounds, { zoom })
    if (hotZoneStyle(kind) === 'none' || hotZoneStyle(kind) === 'close') {
      assert.equal(lock, null, kind)
      continue
    }
    assert.ok(lock, kind)
    const [zone] = overlayHotZones(kind, bounds, { zoom })
    assert.ok(lock.x >= zone.x && lock.y >= zone.y && lock.x + lock.width <= zone.x + zone.width && lock.y + lock.height <= zone.y + zone.height, kind)
    assert.ok(lock.width <= Math.round(50 * zoom) + 1, `${kind}: ${String(lock.width)} px wide`)
  }
  assert.deepEqual(overlayLockZone('fight', WINDOW), { x: 1920 + 380 - 33, y: 304, width: 28, height: 28 })
  assert.deepEqual(overlayLockZone('statLine', { ...WINDOW, height: 30 }), { x: 1920 + 380 - 29, y: 300, width: 28, height: 30 })
})

test('the page and main mean the same box', () => {
  for (const kind of ['fight', 'events', 'statLine'] as const) {
    const zone = overlayLockZone(kind, { x: 0, y: 0, width: 380, height: 320 })
    assert.ok(zone)
    const inside = (x: number, y: number): boolean => inLockBox(overlayLockBox(kind), { x, y }, 380)
    const [right, bottom] = [zone.x + zone.width - 1, zone.y + zone.height - 1]
    assert.ok(inside(zone.x, zone.y) && inside(right, bottom), kind)
    assert.ok(!inside(zone.x - 1, zone.y) && !inside(right + 1, zone.y), kind)
    // The stat line's is as high as the window, whatever that is.
    assert.equal(inside(zone.x, bottom + 1), kind === 'statLine', kind)
  }
})

test('only on Linux, only on X11, and never for the toast, the banner or the con card', () => {
  assert.equal(lockTakesMouse('fight', 'linux', true), true)
  assert.equal(lockTakesMouse('fight', 'linux', false), false)
  assert.equal(lockTakesMouse('fight', 'win32', true), false)
  assert.equal(lockTakesMouse('fight', 'darwin', true), false)
  for (const kind of ['toast', 'alertBanner', 'conCard'] as const) assert.equal(lockTakesMouse(kind, 'linux', true), false, kind)
})

let nextId = 100
/** An overlay's window: bounds, visibility and events, with an X11 id of its own. */
function overlay(): { w: EventEmitter; id: number; bounds: Rectangle; visible: boolean } {
  const id = nextId++
  const o = { w: new EventEmitter(), id, bounds: { ...WINDOW }, visible: true }
  const handle = Buffer.alloc(4)
  handle.writeUInt32LE(id)
  Object.assign(o.w, {
    isDestroyed: () => false,
    isVisible: () => o.visible,
    getBounds: () => o.bounds,
    getNativeWindowHandle: () => handle,
    webContents: { getZoomFactor: () => 1 }
  })
  desk.window = o.w as unknown as BrowserWindow
  return o
}

const wanted: { id: number; part: Shape }[] = []
const last = (): Shape => wanted[wanted.length - 1].part
beforeEach(() => {
  wanted.length = 0
  Object.assign(desk, { kind: 'fight', locked: true, has: false, parked: false, scale: 1, broken: false })
  mock.method(overlayInput, 'set', (id: number, part: Shape) => void wanted.push({ id, part }))
})
afterEach(() => mock.restoreAll())

const RESTING: XRect = { x: 347, y: 4, width: 28, height: 28 }

test('a locked overlay takes the mouse over its lock, in physical pixels of its own window', () => {
  const o = overlay()
  refreshOverlayInput('fight')
  assert.deepEqual(wanted, [{ id: o.id, part: RESTING }])
  desk.scale = 1.5
  refreshOverlayInput()
  assert.deepEqual(last(), { x: 521, y: 6, width: 42, height: 42 })
})

test('parked, hidden, or drawing nothing on purpose, it takes none', () => {
  const o = overlay()
  desk.parked = true
  refreshOverlayInput('fight')
  assert.equal(last(), 'nowhere')
  desk.parked = false
  o.visible = false
  refreshOverlayInput('fight')
  assert.equal(last(), 'nowhere')
  o.visible = true
  setOverlayMarkZones('fight', [], true)
  assert.equal(last(), 'nowhere')
  setOverlayMarkZones('fight', [], false)
  assert.deepEqual(last(), RESTING)
  desk.broken = true
  refreshOverlayInput('fight')
  assert.equal(last(), 'nowhere', 'and none when its part cannot be worked out')
})

test('unlocked, or holding the mouse, it is whole; before its mouse mode is set nothing is said', () => {
  overlay()
  desk.has = true
  refreshOverlayInput('fight')
  assert.equal(last(), 'whole')
  desk.has = null
  refreshOverlayInput('fight')
  assert.equal(wanted.length, 1)
})

test('the part is said again when the window changes size or is shown', () => {
  const o = overlay()
  refreshOverlayInput('fight')
  o.bounds = { ...WINDOW, width: 500 }
  o.w.emit('resize')
  assert.deepEqual(last(), { ...RESTING, x: 467 })
  const said = wanted.length
  o.w.emit('show')
  assert.equal(wanted.length, said + 1)
})

// ------------------------------------------------------------------------------- the watcher's hover

test('a pointer over no X11 window is inside no zone, whatever its last place was', async () => {
  const s = new Server()
  const said: string[] = []
  const p = linuxPresence(
    { eqRootWithSep: '/eq/', runningPollMs: 5_000, tickMs: 1, foregroundEveryTicks: 1, watchCursor: false },
    { say: (line) => said.push(line), connect: s.connect, gameRunning: () => Promise.resolve(false), cmdline: () => Promise.resolve(''), now: () => 0 }
  )
  p.receive(encodeHoverZones('fight', [{ x: 0, y: 0, width: 10, height: 10 }]))
  const hovers = async (): Promise<string[]> => {
    said.length = 0
    await p.tick()
    return said.filter((l) => l.startsWith('V|'))
  }
  assert.deepEqual(await hovers(), ['V|fight|1'])
  s.pointer = { x: 5, y: 5, lost: true }
  assert.deepEqual(await hovers(), ['V|fight|0'])
  p.stop()
})

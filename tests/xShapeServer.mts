// xShapeServer.mts - a stand-in X server for the locked overlays' tests (issue #62): it keeps each window's input shape and
// says where the pointer is. What goes over the wire is x11Client.test.mts's.

import type { X11Client, XRect, XShapeEvents } from '../src/main/x11Client'

export type Shape = XRect | 'nowhere' | 'whole'
/** What Electron's `setIgnoreMouseEvents(true)` leaves. */
export const PIXEL: XRect = { x: 0, y: 0, width: 1, height: 1 }

/** An X server with SHAPE: it keeps each window's input shape, and tells every change of a watched one a moment later. */
export class Server {
  readonly shapes = new Map<number, Shape>()
  /** How often OUR client set one. */
  ours = 0
  connects = 0
  up = true
  hasShape = true
  pointer: { x: number; y: number } | null = { x: 5, y: 5 }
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
      deleteProperty: () => Promise.resolve(),
      hasExtension: () => Promise.resolve(false),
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

export const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

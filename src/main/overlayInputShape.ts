// overlayInputShape.ts - the lock of a LOCKED overlay takes the mouse by itself on Linux under X11 (issue #62).
//
// A locked overlay lets the mouse through, and its lock used to answer only once the presence watcher had seen the
// pointer over it. On a Wayland desktop the X server knows the pointer only while it is over an X11 window, so over the
// bare desktop or a Wayland window the lock never answered. X can cut the part of a window that takes the mouse to a
// shape. Electron only knows "all of it" and one pixel (`setIgnoreMouseEvents`), so the X server is asked itself
// (x11Client.ts): a locked overlay takes the mouse over its lock and nowhere else, and one that is not seen takes none.
//
// WHO ELSE SETS THE SHAPE. Electron puts its own back at every `setIgnoreMouseEvents`, size and opacity change, and at
// times nobody named. So the X server also tells us of every change, and one that is not what we want is set again. Our
// own change is told too: it is what we want, so it ends there.
//
// EVERY FAILURE LEAVES ELECTRON'S OWN SHAPE, one pixel: the lock is dead there, as before, and the game keeps its clicks.
// The watcher's hover works on beside this, for the rest of the title bar over X11 windows.

import { hotZoneStyle } from './overlayHotZone'
import { runsOnX11 } from './overlayWindowType'
import { connectX11, type X11Client, type XRect, type XShape } from './x11Client'
import { logInfo } from './errorLog'
import type { OverlayKind } from '../shared/types'

/** What a window should take the mouse in: all of it (Electron's own way too), a part in its own physical pixels, or nothing. */
export type MousePart = 'whole' | 'nowhere' | XRect

/** How long after a lost or refused connection the X server is asked again. */
export const SHAPE_RETRY_MS = 5_000

/** Does this kind's lock take the mouse by itself? Not a card that rests locked by design: it has no lock to reach. */
export function lockTakesMouse(kind: OverlayKind, platform: string = process.platform, onX11 = runsOnX11()): boolean {
  const style = hotZoneStyle(kind)
  return platform === 'linux' && onX11 && style !== 'none' && style !== 'close'
}

const sameBox = (a: XRect, b: XRect): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** Is the shape the server tells of (`null`: the whole window) the one wanted? */
function isWanted(want: XRect | 'nowhere', box: XRect | null): boolean {
  if (box === null) return false
  return want === 'nowhere' ? box.width === 0 || box.height === 0 : sameBox(want, box)
}

export class InputShaper {
  private readonly wants = new Map<number, MousePart>()
  private x: X11Client | null = null
  private shape: XShape | null = null
  private opening = false
  private unable = false
  private retry: NodeJS.Timeout | null = null

  constructor(
    private readonly connect: () => Promise<X11Client | null>,
    private readonly say: (text: string) => void
  ) {}

  /** Say what a window should take the mouse in. Sent each time, also when nothing changed: Electron may just have set its own. */
  set(window: number, want: MousePart): void {
    const had = this.wants.get(window)
    // A window we never shaped, or gave back, is Electron's.
    if (want === 'whole' && (had === undefined || had === 'whole')) return
    this.wants.set(window, want)
    if (this.shape === null) {
      void this.open()
      return
    }
    if (had === undefined) this.shape.watch(window)
    this.apply(this.shape, window, want)
  }

  /** The window is gone. */
  forget(window: number): void {
    this.wants.delete(window)
  }

  /**
   * For one stretch of a window holding the mouse: has the pointer been over no X11 window at all since? Each call asks
   * the server again and gives the answer known so far. False without a connection: nothing is known.
   */
  lostSince(): () => boolean {
    let lost = false
    let asking = false
    return () => {
      const x = this.shape === null ? null : this.x
      if (x !== null && !asking) {
        asking = true
        void x.pointer().then((at) => {
          asking = false
          lost = at?.lost === true
        })
      }
      return lost
    }
  }

  private apply(shape: XShape, window: number, want: MousePart): void {
    if (want === 'whole') shape.takeMouse(window)
    else shape.takeMouseIn(window, want)
  }

  private readonly changed = (window: number, box: XRect | null): void => {
    const want = this.wants.get(window)
    if (this.shape === null || want === undefined || want === 'whole' || isWanted(want, box)) return
    this.apply(this.shape, window, want)
  }

  private readonly ended = (): void => {
    if (this.shape !== null) this.say('overlay locks: the X server connection was lost')
    this.x = null
    this.shape = null
    this.later()
  }

  private later(): void {
    if (this.retry !== null || this.unable) return
    this.retry = setTimeout(() => {
      this.retry = null
      if (this.wants.size > 0) void this.open()
    }, SHAPE_RETRY_MS)
    this.retry.unref?.()
  }

  private async open(): Promise<void> {
    if (this.opening || this.unable || this.retry !== null) return
    this.opening = true
    const x = await this.connect().catch(() => null)
    const shape = x === null ? null : await x.shape({ changed: this.changed, ended: this.ended })
    this.opening = false
    if (x?.alive() !== true) {
      this.later()
      return
    }
    if (shape === null) {
      this.unable = true
      this.say('overlay locks: the X server cannot shape input, so a lock answers over X11 windows only')
      x.close()
      return
    }
    this.x = x
    this.shape = shape
    this.say('overlay locks: take the mouse by themselves')
    for (const [window, want] of this.wants) {
      shape.watch(window)
      if (want !== 'whole') this.apply(shape, window, want)
    }
  }
}

export const overlayInput = new InputShaper(
  () => connectX11(process.env),
  (text) => logInfo('[everquest-companion]', text)
)

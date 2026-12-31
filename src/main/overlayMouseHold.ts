// overlayMouseHold.ts - which LOCKED overlays take the mouse over their whole window right now, on Linux under X11
// (issue #62), and the clock that ends it. shared/overlayMouseHold.ts says why there is a clock at all.
//
// Only the watcher's ENTER opens a window (and interact mode, which a key asked for). The page can keep it open or let it go.
// Each has its own way to fail, and none of them is needed for the end: the timer here is enough.

import { HOLD_QUIET_MS, type MouseHold } from '../shared/overlayMouseHold'
import type { OverlayKind } from '../shared/types'

interface Hold {
  what: Exclude<MouseHold, 'none'>
  timer: NodeJS.Timeout
}

export class MouseHolds {
  private readonly held = new Map<OverlayKind, Hold>()

  /** `change` is told of every opening and closing; `quiet` when it closed because nothing was heard of the mouse. */
  constructor(private readonly change: (kind: OverlayKind, open: boolean, quiet: boolean) => void) {}

  isOpen(kind: OverlayKind): boolean {
    return this.held.has(kind)
  }

  /** The watcher saw the pointer come into the overlay's zones, or move in them. */
  enter(kind: OverlayKind): void {
    this.hold(kind, this.held.get(kind)?.what ?? 'mouse')
  }

  /** It saw the pointer leave them. An open menu reaches below them, and interact mode is the whole window. */
  leave(kind: OverlayKind): void {
    if (this.held.get(kind)?.what === 'mouse') this.end(kind, false)
  }

  /** The page's word: what it holds the mouse for, said again while the mouse is used. */
  page(kind: OverlayKind, what: MouseHold): void {
    if (what === 'none') this.end(kind, false)
    else if (what === 'interact' || this.isOpen(kind)) this.hold(kind, what)
  }

  /** Forget the hold and tell nobody: the overlay was unlocked or hidden, or its mouse is set anew anyway. */
  release(kind: OverlayKind): boolean {
    const had = this.held.get(kind)
    if (had === undefined) return false
    clearTimeout(had.timer)
    return this.held.delete(kind)
  }

  private hold(kind: OverlayKind, what: Hold['what']): void {
    const opened = !this.release(kind)
    const timer = setTimeout(() => this.end(kind, true), HOLD_QUIET_MS[what])
    timer.unref?.()
    this.held.set(kind, { what, timer })
    if (opened) this.change(kind, true, false)
  }

  private end(kind: OverlayKind, quiet: boolean): void {
    if (this.release(kind)) this.change(kind, false, quiet)
  }
}

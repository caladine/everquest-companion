// presenceHover.ts — the hot-zone hit test both presence watchers run (presenceWorker.ts on Windows,
// presenceWorkerLinux.ts on Linux). Moved out of presenceWorker.ts unchanged, so the Linux watcher can
// use it without loading the Windows calls.

import { encodeHoverTransition, parseHoverZones, pointInHoverZone, type HoverZone } from './presenceProtocol'

/** A cursor position the loop writes in place; `x` is NaN when it could not be read. */
export interface HoverPoint {
  x: number
  y: number
}

/**
 * THE HOT-ZONE HIT TEST (JOS-370), as a closure of its own so the loop below stays readable.
 *
 * It is the whole of what replaced the WH_MOUSE_LL mouse hook: main publishes the rectangles a
 * pinned overlay still wants the mouse in, this holds them, and one cursor point per sample decides
 * whether each key's answer moved. It owns no timer — the loop calls it — and it says something
 * only on an EDGE, like every other block in this file.
 */
export function makeHover(
  say: (line: string) => void,
  /** Linux: a zone is entered only by a pointer that MOVED, and named again every `ms` while it moves in it. On a Wayland
   *  desktop the last place can lie in a zone long after the pointer left (shared/overlayMouseHold.ts). */
  again?: { ms: number; now: () => number }
): {
  /** The cursor, written by the loop's ONE read per tick and shared with the ring's own block. */
  readonly point: HoverPoint
  /** Is anything being watched at all? False means there is no hit test in the loop. */
  active: () => boolean
  /** One sample against every held rectangle. */
  test: (showing: boolean) => void
  /** Apply one downstream line; true when the on/off state changed and the clock must be re-armed. */
  apply: (line: string) => boolean
} {
  /** key -> the rectangles main wants watched, in physical px. EMPTY is the whole off switch. */
  const zones = new Map<string, HoverZone[]>()
  /** key -> what main was last told. Only a CHANGE crosses the wire. */
  const insideNow = new Map<string, boolean>()
  const point: HoverPoint = { x: Number.NaN, y: Number.NaN }

  /** Linux: when each key was last named, and the place before this one. */
  const named = new Map<string, number>()
  const last: HoverPoint = { x: Number.NaN, y: Number.NaN }

  function setInside(key: string, inside: boolean): void {
    if (insideNow.get(key) === inside) return
    insideNow.set(key, inside)
    say(encodeHoverTransition(key, inside))
  }

  function nameAgain(key: string, a: { ms: number; now: () => number }): void {
    const now = a.now()
    if (insideNow.get(key) === true && now - (named.get(key) ?? -Infinity) < a.ms) return
    named.set(key, now)
    insideNow.set(key, true)
    say(encodeHoverTransition(key, true))
  }

  /**
   * A HIDDEN CURSOR IS NOT A CURSOR OVER ANYTHING, and that is `cursorRingActive`'s rule arriving
   * one feature over. EverQuest hides the pointer for the duration of mouselook and re-centers it
   * every frame underneath — so a locked meter sitting anywhere near the middle of the screen would
   * otherwise take the mouse for the whole of a camera turn and stop being click-through at exactly
   * the wrong moment. Hidden reads as OUTSIDE every zone, which releases the capture.
   *
   * A cursor that could not be READ at all is the other case and gets the opposite answer: nothing
   * is said and every key keeps what it had (pointerWatch.ts's rule — an unreadable cursor is not a
   * cursor that left).
   */
  function test(showing: boolean): void {
    if (!Number.isFinite(point.x)) return
    const moved = point.x !== last.x || point.y !== last.y
    last.x = point.x
    last.y = point.y
    for (const [key, rects] of zones) {
      const inside = showing && rects.some((z) => pointInHoverZone(point.x, point.y, z))
      if (again === undefined || !inside) setInside(key, inside)
      else if (moved) nameAgain(key, again)
    }
  }

  /**
   * A KEY THAT STOPS BEING WATCHED WHILE THE CURSOR IS INSIDE IT GETS ITS LEAVE. Main clears a
   * key's zones when its overlay unlocks, closes or parks — and in each of those main re-applies
   * the window's own mouse mode anyway, so the line is redundant there. It is sent regardless,
   * because the one case it is NOT redundant in is the one that would be invisible: a key whose
   * zones simply went away leaves main holding a capture nothing left in this loop will ever end.
   */
  function apply(line: string): boolean {
    const update = parseHoverZones(line)
    if (!update) return false
    const had = zones.size > 0
    for (const key of update.key === null ? [...zones.keys()] : [update.key]) {
      if (update.key !== null && update.zones.length > 0) {
        zones.set(key, update.zones)
        continue
      }
      zones.delete(key)
      if (insideNow.get(key) === true) setInside(key, false)
      insideNow.delete(key)
    }
    return had !== (zones.size > 0)
  }

  return { point, active: () => zones.size > 0, test, apply }
}

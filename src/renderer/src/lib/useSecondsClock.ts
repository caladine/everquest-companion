// useSecondsClock — the local 1 Hz clock every countdown reads: the Timers tab, the respawn
// overlay and the buffs overlay. A timer must recede while the log is idle, which is exactly when
// no delta is coming; every row already carries its own start, so this costs one render a second
// and zero IPC. In lib/ so the overlay bundle can use it without the Timers tab's data seam.
//
// The same file holds the other local clocks (`useNow` at any period, `useTicker` for the surfaces
// whose clock starts after paint), so a surface never hand-rolls an interval of its own.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * A clock that ticks every `everyMs` while `running`.
 *
 * It ticks only while `running` (something on screen to time), so an empty window does not redraw
 * on every period. A clock that starts again reads the time before the frame paints, so a row never
 * shows the time the clock stopped at.
 */
export function useNow(everyMs: number, running = true): number {
  const [now, setNow] = useState(() => Date.now())
  const stopped = useRef(false)
  useLayoutEffect(() => {
    if (!running) {
      stopped.current = true
      return
    }
    if (stopped.current) setNow(Date.now())
    stopped.current = false
    const id = setInterval(() => {
      setNow(Date.now())
    }, everyMs)
    return () => {
      clearInterval(id)
    }
  }, [running, everyMs])
  return now
}

/**
 * One shared 1 Hz clock. Every countdown on the surface reads this and nothing else (`useNow`,
 * one second apart).
 */
export function useSecondsClock(running = true): number {
  return useNow(1000, running)
}

/**
 * A clock that ticks every `everyMs` while `running`, started after paint (a passive effect). With
 * `readOnStart` it reads the time each time it starts, mount included; without it the first reading
 * is the one taken at mount.
 */
export function useTicker(everyMs: number, running = true, readOnStart = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    if (readOnStart) setNow(Date.now())
    const id = setInterval(() => {
      setNow(Date.now())
    }, everyMs)
    return () => {
      clearInterval(id)
    }
  }, [running, everyMs, readOnStart])
  return now
}

// lib/useSteps.ts — A KEPT ANSWER WORKED OUT A SLICE AT A TIME (shared/steps.ts), for a sum too long for one frame: `kept`
// (lib/kept.ts) with the same slot and the same spelled-out key, but the window draws between the slices.

import { useEffect, useRef, useState } from 'react'
import { runFor, type Steps } from '@shared/steps'
import { isKept, type Kept } from './kept'

/** The longest one slice holds the window. */
const SLICE_MS = 12

interface Asked<T> {
  key: readonly unknown[]
  start: (() => Steps<T>) | null
}

/**
 * The slot's answer for `key`; null while it is worked out, or while `start` is null (something it reads is loading).
 * A key that moves does NOT stop the sum under way: it ends, its answer goes in the slot under its own key (the caller may
 * show it meanwhile), and the newest key is next. Stopping each time would never answer while the log keeps things moving.
 */
export function useSteps<T>(slot: Kept<T>, key: readonly unknown[], start: (() => Steps<T>) | null): T | null {
  const [, drawn] = useState(0)
  const newest = useRef<Asked<T>>({ key, start })
  const timer = useRef(0)
  // after every draw: the key is a list of its own each time, and comparing it to the slot's is a few `Object.is`
  useEffect(() => {
    newest.current = { key, start }
    if (timer.current !== 0) return
    const next = (): void => {
      timer.current = 0
      const { key: at, start: begin } = newest.current
      if (begin === null || isKept(slot, at)) return
      const steps = begin()
      const slice = (): void => {
        const done = runFor(steps, SLICE_MS, () => performance.now())
        if (done !== null) {
          slot.last = { key: at, value: done.value }
          drawn((n) => n + 1)
        }
        timer.current = window.setTimeout(done === null ? slice : next, 0)
      }
      timer.current = window.setTimeout(slice, 0)
    }
    next()
  })
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      timer.current = 0
    },
    []
  )
  return start !== null && isKept(slot, key) ? (slot.last?.value ?? null) : null
}

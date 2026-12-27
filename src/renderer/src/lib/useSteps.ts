// lib/useSteps.ts — A KEPT ANSWER WORKED OUT A SLICE AT A TIME (shared/steps.ts), for a sum too long for one frame: `kept`
// (lib/kept.ts) with the same slot and the same spelled-out key, but the window draws between the slices.

import { useEffect, useState } from 'react'
import { runFor, type Steps } from '@shared/steps'
import { isKept, type Kept } from './kept'

/** The longest one slice holds the window. */
const SLICE_MS = 12

const sameKey = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((x, i) => Object.is(x, b[i]))

/** The slot's answer for `key`; null while it is worked out, or while `start` is null (something it reads is loading). */
export function useSteps<T>(slot: Kept<T>, key: readonly unknown[], start: (() => Steps<T>) | null): T | null {
  const [, drawn] = useState(0)
  // the key in force, one identity while its entries stand, for the effect to hang on
  const [asked, setAsked] = useState<{ key: readonly unknown[]; start: typeof start }>({ key, start })
  if (!sameKey(asked.key, key) || (asked.start === null) !== (start === null)) setAsked({ key, start })
  useEffect(() => {
    if (asked.start === null || isKept(slot, asked.key)) return undefined
    const steps = asked.start()
    let timer = 0
    const slice = (): void => {
      const done = runFor(steps, SLICE_MS, () => performance.now())
      if (done === null) {
        timer = window.setTimeout(slice, 0)
        return
      }
      slot.last = { key: asked.key, value: done.value }
      drawn((n) => n + 1)
    }
    timer = window.setTimeout(slice, 0)
    return () => window.clearTimeout(timer)
  }, [slot, asked])
  return start !== null && isKept(slot, key) ? (slot.last?.value ?? null) : null
}

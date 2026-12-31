// useZoneInteract — the pinned Zone & loot overlay's INTERACT MODE (owner, 2026-11-28). Pinned is
// click-through; the interact hotkey (Preferences > Hotkeys, a registered key, never a keyboard
// hook) hands the whole window the mouse and the overlay draws a border and a banner. The hotkey
// again, or the mouse leaving for 2 s after it came in, pins it again.
//
// It holds a capture reason of its own, 'interact'. Main's leave watch drops every reason once the
// pointer is outside, so while the 2 s run the reason is taken again: that is how a pointer that
// comes back in time still finds the window listening, and one that has not come in yet is waited for.
// Bounded: it stops when the 2 s are up, or at the hotkey. On Linux under X11 the page may not be told that the pointer left, so there it
// also ends once nothing was heard of the mouse for a while (shared/overlayMouseHold.ts), come in or not.

import { useEffect, useRef, useState } from 'react'
import { onOverlayPointerExit, onOverlayQuiet } from './pointerExit'
import type { OverlayChrome } from './useOverlayChrome'

/** How long the pointer may be away before interact mode ends (owner: "for 2 s"). */
export const INTERACT_LEAVE_MS = 2000

export function useZoneInteract(chrome: Pick<OverlayChrome, 'locked' | 'capture'>): { interact: boolean; onEnter: () => void } {
  const [interact, setInteract] = useState(false)
  const on = useRef(false)
  const entered = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chromeRef = useRef(chrome)
  chromeRef.current = chrome

  const stopTimer = (): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }
  const set = (next: boolean): void => {
    on.current = next
    entered.current = false
    stopTimer()
    setInteract(next)
    chromeRef.current.capture('interact', next)
  }
  const setRef = useRef(set)
  setRef.current = set

  // Unpinning, or pinning from elsewhere, ends it: the lock is the mode's ground.
  useEffect(() => {
    on.current = false
    entered.current = false
    stopTimer()
    setInteract(false)
  }, [chrome.locked])

  useEffect(
    () =>
      window.eqOverlay.onZoneLootInteract(() => {
        if (chromeRef.current.locked) setRef.current(!on.current)
      }),
    []
  )

  useEffect(
    () =>
      onOverlayPointerExit(() => {
        if (!on.current) return
        setTimeout(() => {
          if (on.current) chromeRef.current.capture('interact', true)
        }, 0)
        // The 2 s are for a pointer that left: one that has not come in yet keeps the mode on.
        if (entered.current) timer.current ??= setTimeout(() => setRef.current(false), INTERACT_LEAVE_MS)
      }),
    []
  )

  useEffect(
    () =>
      onOverlayQuiet(() => {
        if (on.current) setRef.current(false)
      }),
    []
  )

  useEffect(() => stopTimer, [])

  return {
    interact,
    onEnter: () => {
      if (!on.current) return
      entered.current = true
      stopTimer()
    }
  }
}

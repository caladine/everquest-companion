// useLockSensor - the pointer is over a LOCKED overlay's lock, seen by the page itself (issue #62). On Linux under X11 main
// lets the window take the mouse over its lock and nowhere else (main/overlayInputShape.ts), so the page gets real mouse
// events there and need not wait for main's hover. Everywhere else a locked window gets none, and this listens to nothing.

import { useEffect, type RefObject } from 'react'
import { inLockBox, overlayLockBox } from '../../../shared/overlayLockBox'

export function useLockSensor(locked: boolean, over: RefObject<(inside: boolean) => void>): void {
  useEffect(() => {
    if (!locked || !window.eqOverlay.lockTakesMouse) return undefined
    const box = overlayLockBox(window.eqOverlay.kind)
    const onMove = (ev: MouseEvent): void => over.current(inLockBox(box, { x: ev.clientX, y: ev.clientY }, window.innerWidth))
    document.addEventListener('mousemove', onMove)
    return () => document.removeEventListener('mousemove', onMove)
  }, [locked, over])
}

// main/overlayResize.ts - the window half of moving and resizing an overlay by what its page draws (shared/overlayResize.ts).
// The rectangle is the USER's, so it is set plainly and saved like any other resize (overlayBounds.ts).

import type { BrowserWindow, Rectangle } from 'electron'
import { gripMovesOrigin, overlayResized, readOverlayResizeStep, type OverlayGrip } from '../shared/overlayResize'
import type { OverlayKind } from '../shared/types'
import { overlayResizes, overlaySizeLimits } from './overlayLayout'
import { windowsKnowTheirPlace } from './overlayWindowType'

const drags = new WeakMap<BrowserWindow, { edge: OverlayGrip; from: Rectangle }>()

type Step = (w: BrowserWindow | null, kind: OverlayKind, locked: boolean, raw: unknown) => void

/** Is a drag by this grip refused? The toast never resizes. Where a window cannot place itself (native Wayland) only the
 *  right and bottom edges are taken: `setBounds` changes the size there and never the place, so a drag by the top or left
 *  would grow the window on the other side. */
function gripRefused(kind: OverlayKind, edge: OverlayGrip, placesItself: boolean): boolean {
  return (edge !== 'move' && !overlayResizes(kind)) || (!placesItself && gripMovesOrigin(edge))
}

/** The step function, for windows that can or cannot place themselves; asked at each start of a drag. */
export function overlayResizer(placesItself: () => boolean = windowsKnowTheirPlace): Step {
  return (w, kind, locked, raw) => {
    const step = readOverlayResizeStep(raw)
    if (w === null || w.isDestroyed() || step === null) return
    if (step.phase === 'end' || locked || (step.phase === 'start' && gripRefused(kind, step.edge, placesItself()))) {
      drags.delete(w)
      return
    }
    if (step.phase === 'start') {
      drags.set(w, { edge: step.edge, from: w.getBounds() })
      return
    }
    const d = drags.get(w)
    if (d !== undefined) w.setBounds(overlayResized(d.from, d.edge, step, overlaySizeLimits(kind)))
  }
}

/** One step of a drag. A locked overlay ignores it, and the toast moves but never resizes. The limits are the kind's own:
 *  a window that moves itself is not `resizable` to Electron (overlayWindowType.ts), which then calls its size the limit. */
export const stepOverlayResize: Step = overlayResizer()

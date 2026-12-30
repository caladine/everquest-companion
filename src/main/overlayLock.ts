// overlayLock.ts - an overlay's lock (its pin), from every place that changes it: the overlay's own button, the alert
// banner, toast and con card controls, and the overlay list in the main window (a row's lock button, "Unlock all
// overlays").
//
// THE LIST IS A WAY OUT, NOT A SHORTCUT (fork issue #62). A locked overlay lets the mouse through, so its own lock
// button answers only once the presence watcher has seen the pointer over it. On a Wayland desktop the X server does not
// know where the pointer is while it is over the bare desktop or a native Wayland window, so there the button never
// shows. The list asks nothing of the pointer.

import { IPC } from '../shared/ipc'
import { OVERLAY_KINDS, type OverlayKind } from '../shared/types'
import { logInfo } from './errorLog'
import { isStripKind } from './overlayLayout'
import { getOverlayConfig, setOverlayConfig } from './store'
import { applyOverlayLocked, getMainWindow, isOverlayOpen, pushBannerLock, sendToMain, sendToOverlay } from './windows'

/** Which overlays are locked, for the main window's list. */
export function overlayLockMap(): Record<OverlayKind, boolean> {
  return Object.fromEntries(OVERLAY_KINDS.map((k) => [k, getOverlayConfig(k).locked])) as Record<OverlayKind, boolean>
}

/** Tell the main window the locks again: every change goes through here, so its list is right while it is open. */
export function pushOverlayLocks(): void {
  sendToMain(IPC.onOverlayLocks, overlayLockMap())
}

/** Save the lock, put the window in its mouse mode, and tell its page. */
export function setOverlayLocked(kind: OverlayKind, locked: boolean): void {
  const next = setOverlayConfig(kind, { locked })
  applyOverlayLocked(kind, locked)
  sendToOverlay(kind, IPC.onOverlayConfig, { kind, config: next })
  if (kind === 'alertBanner') pushBannerLock()
  pushOverlayLocks()
}

/** The same, asked for by a window. Locking takes the overlay's focus away, and on Windows that hands the foreground to
 *  whatever is under the overlay, the game (windows.ts, `setOverlayFocusable`). Asked for in the main window it goes back
 *  there, so several overlays can be locked in a row. */
export function askOverlayLocked(from: Electron.WebContents, kind: OverlayKind, locked: boolean): void {
  const main = getMainWindow()
  const wasInFront = main !== null && from === main.webContents && main.isFocused()
  setOverlayLocked(kind, locked)
  if (wasInFront && !main.isFocused()) main.focus()
}

/** Unlock every open overlay that is locked; the kinds it unlocked. The toast, the alert banner and the con card rest
 *  locked and are left alone: unlocked, they stand on the screen to be moved. */
export function unlockOverlays(): OverlayKind[] {
  const locked = OVERLAY_KINDS.filter((k) => !isStripKind(k) && isOverlayOpen(k) && getOverlayConfig(k).locked)
  for (const kind of locked) setOverlayLocked(kind, false)
  logInfo('[everquest-companion]', `overlays unlocked: ${locked.join(', ') || 'none was locked'}`)
  return locked
}

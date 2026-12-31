// overlayWindowType.ts: the window type an overlay is created with.
//
// Windows: 'toolbar' is WS_EX_TOOLWINDOW, which keeps an overlay out of Alt-Tab. Linux: the same word becomes
// _NET_WM_WINDOW_TYPE_TOOLBAR, and KDE's window manager never lets a toolbar be resized (KWin `X11Window::isResizable`), so
// no border could be dragged (issue #49). 'utility' is the X11 type for a small floating palette: resizable, and KWin's
// task switcher passes over it too. Mac: 'panel' floats over a full-screen app and shows on every desktop (Electron's own
// words; not tried by us), and 'toolbar' is no type there.

import { runningOzonePlatform } from '../shared/linuxLaunch'

export function overlayWindowType(platform: string = process.platform): 'toolbar' | 'utility' | 'panel' {
  if (platform === 'darwin') return 'panel'
  return platform === 'linux' ? 'utility' : 'toolbar'
}

/**
 * Does the overlay's page move and resize its window, instead of the desktop?
 *
 * On X11 Electron makes a window created with `focusable: false`, as a locked overlay is, one the window manager never
 * manages (override-redirect), for as long as it lives. That is what keeps it above a full-screen game: KWin puts every
 * window it does manage under the full-screen one in use, whatever its type or level. But nobody answers a drag on it, so
 * once unlocked it could be neither moved nor resized. The page does both then (overlay/ResizeEdges.tsx).
 */
export function overlayMovesItself(openedLocked: boolean, platform: string = process.platform, onX11 = runsOnX11()): boolean {
  return platform === 'linux' && onX11 && openedLocked
}

/**
 * Is this overlay a window the X11 window manager manages? One opened unlocked, on X11. Such a window is listed in the
 * desktop's taskbar unless it is asked not to be (overlayTaskbar.ts).
 */
export function windowManagerManages(openedLocked: boolean, platform: string = process.platform, onX11 = runsOnX11()): boolean {
  return platform === 'linux' && onX11 && !openedLocked
}

/** The platform this process really runs on. A player may keep native Wayland, and a start that could not be relaunched
 *  is one too (shared/linuxLaunch.ts); there every window is the desktop's. */
export const runsOnX11 = (): boolean => runningOzonePlatform(process.argv, process.env) === 'x11'

/**
 * Can a window say where it is on the screen, and be put somewhere? Not on native Wayland: the desktop places every
 * window, and its `getBounds()` holds no real position. What is read there is never written down as the player's choice
 * (issue #62: an update started the app on Wayland, and every saved overlay place was lost).
 */
export function windowsKnowTheirPlace(platform: string = process.platform, onX11 = runsOnX11()): boolean {
  return platform !== 'linux' || onX11
}

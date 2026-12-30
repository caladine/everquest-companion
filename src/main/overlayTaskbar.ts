// main/overlayTaskbar.ts - an overlay kept out of the desktop's taskbar and pager on Linux.
//
// Electron's `skipTaskbar` does nothing on Linux (45.5.0: `NativeWindowViews::SetSkipTaskbar` has Windows code only), so
// an overlay the window manager manages stood in KDE's taskbar as "DPS Overlay" (seen in issue #62). The window manager is
// asked itself, each time the window is shown: a hidden window is withdrawn, and the state goes with it. An overlay
// opened locked is managed by nobody and is in no taskbar (overlayWindowType.ts).

import type { BrowserWindow } from 'electron'
import { logError } from './errorLog'
import { windowManagerManages } from './overlayWindowType'
import { connectX11, type X11Client } from './x11Client'

const STATES = ['_NET_WM_STATE_SKIP_TASKBAR', '_NET_WM_STATE_SKIP_PAGER'] as const
/** The ask can reach the window manager before the window does; it is made again until the window holds the state. */
export const TASKBAR_TRIES = 4
export const TASKBAR_WAIT_MS = 300

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Does a `_NET_WM_STATE` value (32-bit atoms) hold every one of these? */
export function stateHolds(value: Buffer | undefined, atoms: readonly number[]): boolean {
  const held = new Set<number>()
  for (let at = 0; value !== undefined && at + 4 <= value.length; at += 4) held.add(value.readUInt32LE(at))
  return atoms.every((a) => held.has(a))
}

/** Ask for the two states until the window holds them. True when it does. */
export async function askOffTaskbar(x: X11Client, window: number, wait: (ms: number) => Promise<void> = pause): Promise<boolean> {
  const [state, ...atoms] = await Promise.all(['_NET_WM_STATE', ...STATES].map((name) => x.atom(name)))
  if (state === 0 || atoms.includes(0)) return false
  for (let i = 0; i < TASKBAR_TRIES && x.alive(); i++) {
    await x.addState(window, state, atoms)
    await wait(TASKBAR_WAIT_MS)
    if (stateHolds((await x.property(window, state))?.value, atoms)) return true
  }
  return false
}

async function keepOffTaskbar(w: BrowserWindow): Promise<void> {
  if (w.isDestroyed()) return
  const window = w.getNativeWindowHandle().readUInt32LE(0)
  const x = await connectX11(process.env)
  if (x === null) return
  try {
    await askOffTaskbar(x, window)
  } finally {
    x.close()
  }
}

/** Keep an overlay the window manager manages out of the taskbar, from its first showing on. Nothing on Windows, on a
 *  Mac, on native Wayland, or for a window nobody manages. */
export function installOverlayTaskbar(w: BrowserWindow, openedLocked: boolean): void {
  if (!windowManagerManages(openedLocked)) return
  w.on('show', () => {
    keepOffTaskbar(w).catch((err: unknown) => logError('main:overlayTaskbar', err))
  })
}

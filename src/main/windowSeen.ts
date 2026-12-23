// windowSeen.ts — make an open window drawn, or not, without hiding it (windows.ts "overlay PARK": a
// window that really hides flashes a stale frame when it comes back, and showing it again moves the
// stacking order).
//
// Windows and macOS: opacity 1 or 0. ON LINUX setOpacity DOES NOTHING (Electron's own note), so there
// the window's shape is cut to a rectangle outside the window: nothing is drawn and clicks fall through.
// Electron says an empty list gives the whole window back; on X11 it leaves a shape of nothing (measured
// 2026-12-23, Electron 45 under Xvfb), so "seen" is a rectangle larger than any window.

import type { BrowserWindow, Rectangle } from 'electron'

const EVERYWHERE: Rectangle = { x: 0, y: 0, width: 16_384, height: 16_384 }
const NOWHERE: Rectangle = { x: -2, y: -2, width: 1, height: 1 }

export function setWindowSeen(w: Pick<BrowserWindow, 'setOpacity' | 'setShape'>, seen: boolean, platform: string = process.platform): void {
  if (platform === 'linux') w.setShape([seen ? EVERYWHERE : NOWHERE])
  else w.setOpacity(seen ? 1 : 0)
}

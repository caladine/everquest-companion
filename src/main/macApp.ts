// macApp.ts: what only a Mac app has: the menu bar menu, the Dock icon's click, and an icon in the menu bar at the right
// size. Called from index.ts and tray.ts on macOS alone. Never run on a Mac by us yet.

import { readFileSync } from 'node:fs'
import { Menu, Tray, app, nativeImage, type BrowserWindow } from 'electron'
import trayMacAsset from '../../build/tray-mac.png?asset'
import { macMenuTemplate, type MacMenuActions } from './macMenu'

const NAME = 'EQ Legends Companion CE'

/** The Mac tray. macOS draws a picture at its own size in points, so 36 px is handed over as 18 points at 2x. */
export function createMacTray(): Tray {
  return new Tray(nativeImage.createFromBuffer(readFileSync(trayMacAsset), { scaleFactor: 2 }))
}

export function installMacApp(getMainWindow: () => BrowserWindow | null, actions: MacMenuActions): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate(macMenuTemplate(NAME, actions, !app.isPackaged)))
  // The Dock icon was clicked. Closing the window hides it, and an open overlay still counts as a window, so the test
  // is the main window's own state. A first start sends this too: that window shows itself once it is drawn.
  app.on('activate', () => {
    const w = getMainWindow()
    if (!w || w.webContents.isLoading()) return
    if (!w.isVisible() || w.isMinimized()) actions.open()
  })
}

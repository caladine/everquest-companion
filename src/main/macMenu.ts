// macMenu.ts: the menu bar of the Mac app. A Mac app without an Edit menu has no Cmd+C or Cmd+V, and Electron's own
// default menu offers Reload and the developer tools to a player. Data only, so a node test can read it (macApp.ts puts
// it up). Windows and Linux have no menu bar here and never load this.

import type { MenuItemConstructorOptions } from 'electron'

export interface MacMenuActions {
  open: () => void
  /** The app's own quit (tray.ts `requestQuit`), which saves more on the way out than the `quit` role does. */
  quit: () => void
}

export function macMenuTemplate(name: string, actions: MacMenuActions, dev: boolean): MenuItemConstructorOptions[] {
  return [
    {
      label: name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { label: `Quit ${name}`, accelerator: 'Cmd+Q', click: actions.quit }
      ]
    },
    { role: 'editMenu' },
    ...(dev ? [{ role: 'viewMenu' as const }] : []),
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' },
        { type: 'separator' },
        { label: `Open ${name}`, click: actions.open },
        { role: 'front' }
      ]
    }
  ]
}

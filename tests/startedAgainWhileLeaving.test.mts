// STARTING THE APP AGAIN WHILE IT IS STILL CLOSING (main/index.ts).
//
// With the tray off, closing the window leaves the process alive for up to 2 s to save the character's
// Gaps, still holding the single-instance lock. A second launch in that time quit at once and the first
// dropped its request, so nothing opened. index.ts is the composition root and cannot be loaded here.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = (path: string): string => readFileSync(new URL(`../src/main/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

test('a second launch while the last window is gone is remembered, and the app reopens on its way out', () => {
  const index = src('index.ts')
  const second = index.slice(index.indexOf("app.on('second-instance'"))
  assert.match(second, /if \(windowsClosed\) \{\s*startedAgain = true\s*return\s*\}\s*const mainWindow = getMainWindow\(\)/)
  const closed = index.slice(index.indexOf("app.on('window-all-closed'"))
  assert.match(closed, /if \(startedAgain && !installsOnQuit\(\)\) app\.relaunch\(\)\s*app\.quit\(\)/)
})

test('never beside an update being installed on quit: the installer closes whatever is running', () => {
  assert.match(src('updater.ts'), /export function installsOnQuit\(\): boolean \{\s*return libraryLoaded && quitArmed && autoUpdater\.autoInstallOnAppQuit\s*\}/)
})

// Issue #49: KDE refuses to resize a window of type 'toolbar', so an overlay on Linux is a 'utility' window
// (main/overlayWindowType.ts). scripts/community/linux-smoke.mts drags a real one under KDE's window manager.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { overlayMovesItself, overlayWindowType, windowManagerManages, windowsKnowTheirPlace } from '../src/main/overlayWindowType'

test('an overlay is a utility window on Linux only', () => {
  assert.equal(overlayWindowType('linux'), 'utility')
  assert.equal(overlayWindowType('win32'), 'toolbar', 'Windows needs it to stay out of Alt-Tab')
  assert.equal(overlayWindowType('darwin'), 'panel', 'macOS has no toolbar type')
})

test('the overlay windows are created with it', () => {
  const src = readFileSync(new URL('../src/main/windows.ts', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('export function createOverlayWindow('), src.indexOf('export function', src.indexOf('export function createOverlayWindow(') + 1))
  assert.match(body, /\btype: overlayWindowType\(\)/)
  assert.match(body, /\bresizable: overlayResizes\(kind\) && !selfMoved\b/)
})

test('only an overlay opened locked on Linux moves itself', () => {
  assert.equal(overlayMovesItself(true, 'linux', true), true)
  assert.equal(overlayMovesItself(false, 'linux', true), false, "an unlocked one is the desktop's to move")
  assert.equal(overlayMovesItself(true, 'linux', false), false, 'on native Wayland too')
  assert.equal(overlayMovesItself(true, 'win32', true), false)
  assert.equal(overlayMovesItself(true, 'darwin', true), false)
})

// Issue #62: on native Wayland a window's rectangle holds no real position, so it is never saved.
test('only a native Wayland window does not know its place', () => {
  assert.equal(windowsKnowTheirPlace('linux', true), true)
  assert.equal(windowsKnowTheirPlace('linux', false), false)
  assert.equal(windowsKnowTheirPlace('win32', false), true)
  assert.equal(windowsKnowTheirPlace('darwin', false), true)
})

test('nothing is written down for an overlay that does not know its place', () => {
  const src = readFileSync(new URL('../src/main/overlayBounds.ts', import.meta.url), 'utf8')
  const save = src.slice(src.indexOf('const save = '), src.indexOf("if (process.platform !== 'linux')"))
  assert.ok(save.indexOf('!windowsKnowTheirPlace()') > 0 && save.indexOf('!windowsKnowTheirPlace()') < save.indexOf('setOverlayConfig('))
  const grow = src.slice(src.indexOf('export function restoreOverlayGrowBounds'), src.indexOf('export function markAppliedBounds'))
  assert.ok(grow.indexOf('!windowsKnowTheirPlace()') > 0 && grow.indexOf('!windowsKnowTheirPlace()') < grow.indexOf('setOverlayConfig('))
})

// Electron's `skipTaskbar` does nothing on Linux, so a managed overlay is asked off the taskbar another way (overlayTaskbar.ts).
test('only an overlay opened unlocked on X11 is one the window manager manages', () => {
  assert.equal(windowManagerManages(false, 'linux', true), true)
  assert.equal(windowManagerManages(true, 'linux', true), false, 'opened locked, nobody manages it')
  assert.equal(windowManagerManages(false, 'linux', false), false, 'native Wayland has no X11 window manager')
  assert.equal(windowManagerManages(false, 'win32', true), false)
  assert.equal(windowManagerManages(false, 'darwin', true), false)
})

test('every overlay window is handed to the taskbar ask', () => {
  const src = readFileSync(new URL('../src/main/windows.ts', import.meta.url), 'utf8')
  assert.match(src, /installOverlayTaskbar\(w, locked\)/)
})

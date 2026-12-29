// macBuild.test.mts: the Mac test build (docs/community/plans/2026-12-22-linux-mac.md). Two promises are kept here: it is
// told apart from the builds players have, and nothing about it can reach a Windows or Linux release.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { macMenuTemplate } from '../src/main/macMenu'
import { MAC_POINTER_MS, startMacWatcher } from '../src/main/macWatcher'
import { WATCHER_HEARTBEAT_MS, WATCHER_STALE_MS, WATCHER_STOP_MESSAGE, encodeHoverZones, parsePresenceLine } from '../src/main/presenceProtocol'
import { updaterOffReason, updatesOffWords } from '../src/shared/selfUpdate'
import { updateChipState, updatePrefsChip } from '../src/shared/update'
import type { UpdateStatus } from '../src/shared/types'

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

// ---- updates

test('only a dev run and the Mac build keep the updater off', () => {
  assert.equal(updaterOffReason(true, 'win32'), null)
  assert.equal(updaterOffReason(true, 'linux'), null)
  assert.equal(updaterOffReason(true, 'darwin'), 'mac')
  for (const platform of ['win32', 'linux', 'darwin']) assert.equal(updaterOffReason(false, platform), 'dev')
})

test('the Mac build says it cannot update itself, and never calls itself a dev build', () => {
  const mac: UpdateStatus = { state: 'idle', disabled: true, disabledWhy: 'mac' }
  const chip = updatePrefsChip(mac, updateChipState(mac, '0.1.90'), false)
  assert.match(chip.label, /Mac/)
  for (const said of [chip.label, ...Object.values(updatesOffWords('mac'))]) assert.doesNotMatch(said, /\bdev\b/)
  assert.match(updatesOffWords(undefined).line, /dev/)
})

test('the Mac package carries no update feed and asks for no certificate', () => {
  const yml = read('electron-builder.yml')
  const mac = yml.slice(yml.indexOf('\nmac:\n'))
  assert.match(mac, /^ {2}publish: null$/m)
  assert.match(mac, /^ {2}identity: '-'$/m)
  assert.match(mac, /^ {2}hardenedRuntime: false$/m, 'on, macOS refuses Electron`s own libraries in an ad hoc app')
})

// ---- the workflow

test('the Mac workflow starts by hand only, cannot write, and holds no secret', () => {
  const yml = read('.github/workflows/community-mac.yml')
  assert.match(yml, /^on:\n {2}workflow_dispatch:\n {4}inputs:\n/m)
  assert.equal(/^ {2}(push|pull_request\w*|schedule|workflow_run|workflow_call|release):/m.test(yml), false)
  assert.match(yml, /^permissions: \{\}$/m)
  assert.match(yml, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m)
  assert.equal(/secrets\.|: write|gh release/.test(yml.replace(/^#.*$/gm, '')), false)
})

test('no other workflow and no release script knows of a Mac file', () => {
  const files = [
    ...readdirSync(new URL('../.github/workflows', import.meta.url)).filter((f) => f !== 'community-mac.yml').map((f) => `.github/workflows/${f}`),
    ...['release-complete.sh', 'publish-release.sh', 'publish-linux.sh', 'verify-release.sh', 'release-gate.sh', 'release-tag.sh'].map((f) => `scripts/community/${f}`)
  ]
  for (const file of files) assert.equal(/community-mac|\.dmg|-mac-|dist:mac/.test(read(file)), false, file)
})

// ---- the icon

test('the Mac icon file is whole and reaches 1024 px', () => {
  const buf = readFileSync(new URL('../build/icon.icns', import.meta.url))
  assert.equal(buf.toString('latin1', 0, 4), 'icns')
  assert.equal(buf.readUInt32BE(4), buf.length)
  const widths: number[] = []
  let at = 8
  while (at < buf.length) {
    assert.equal(buf.readUInt32BE(at + 8), 0x89504e47, 'each frame is a PNG')
    widths.push(buf.readUInt32BE(at + 24))
    at += buf.readUInt32BE(at + 4)
  }
  assert.equal(at, buf.length)
  for (const size of [16, 32, 128, 256, 512, 1024]) assert.ok(widths.includes(size), `${String(size)} px`)
})

// ---- the pointer watcher

test('the Mac watcher says when the pointer enters and leaves a zone, and nothing about the game', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setImmediate'] })
  let at = { x: 0, y: 0 }
  const said: string[] = []
  let exit: number | null = null
  const w = startMacWatcher(() => at)
  w.on('message', (line) => said.push(String(line)))
  w.on('exit', (code) => (exit = code))
  const move = (x: number, y: number): void => {
    at = { x, y }
    t.mock.timers.tick(MAC_POINTER_MS)
  }
  move(15, 15)
  assert.deepEqual(said, [], 'nothing is watched before a zone is asked for')
  w.postMessage(encodeHoverZones('fight', [{ x: 10, y: 10, width: 20, height: 20 }]))
  move(15, 15)
  move(16, 16)
  move(100, 100)
  const hovers = said.map((l) => parsePresenceLine(l)).filter((r) => r?.t === 'hover')
  assert.deepEqual(hovers, [
    { t: 'hover', key: 'fight', inside: true },
    { t: 'hover', key: 'fight', inside: false }
  ])
  // Alive in main's eyes: a beat well inside the time after which it is taken for stuck.
  said.length = 0
  t.mock.timers.tick(WATCHER_HEARTBEAT_MS)
  assert.ok(WATCHER_HEARTBEAT_MS < WATCHER_STALE_MS)
  assert.deepEqual([...new Set(said)], ['H'])
  // Asked to stop, it goes quiet and says it ended.
  w.postMessage(WATCHER_STOP_MESSAGE)
  said.length = 0
  t.mock.timers.tick(WATCHER_STALE_MS)
  assert.deepEqual(said, [])
  assert.equal(exit, 0)
})

// ---- the menu bar menu

test('the Mac menu copies, pastes and quits the app`s own way', () => {
  let quits = 0
  const actions = { open: () => undefined, quit: () => (quits += 1) }
  const menu = macMenuTemplate('App', actions, false)
  assert.ok(menu.some((m) => m.role === 'editMenu'))
  assert.equal(menu.some((m) => m.role === 'viewMenu'), false, 'no reload or developer tools for a player')
  const items = menu.flatMap((m) => (Array.isArray(m.submenu) ? m.submenu : []))
  assert.equal(items.some((i) => i.role === 'quit'), false)
  const quit = items.find((i) => i.accelerator === 'Cmd+Q')
  ;(quit?.click as () => void)()
  assert.equal(quits, 1)
})

// ---- Windows and Linux are left as they were

test('the Mac-only code is reached on a Mac alone', () => {
  const guard = "process.platform === 'darwin'"
  const line = (file: string, needle: string): string => read(file).split('\n').find((l) => l.includes(needle) && !l.startsWith('import')) ?? ''
  assert.ok(line('src/main/index.ts', 'installMacApp(').includes(guard))
  assert.ok(line('src/main/tray.ts', 'createMacTray(').includes(guard))
  assert.ok(line('src/main/presence.ts', 'startMacWatcher(').includes(guard))
  assert.match(read('src/main/presence.ts'), /process\.platform === 'darwin' \? startMacWatcher\([^\n]* : new Worker\(WORKER_PATH/)
  // Windows and Linux still open the window by a click on the tray icon.
  assert.match(line('src/main/tray.ts', "tray.on('click'"), /process\.platform !== 'darwin'/)
})

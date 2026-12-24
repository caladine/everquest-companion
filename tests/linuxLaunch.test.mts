// linuxLaunch.test.mts — the native Linux build's start: X11 for the overlays, the speech switch,
// and nothing at all on Windows or a Mac (shared/linuxLaunch.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  linuxChromiumSwitches,
  needsX11Relaunch,
  ozoneOnCommandLine,
  wantedOzonePlatform,
  x11RelaunchArgs
} from '../src/shared/linuxLaunch'

const WAYLAND = { WAYLAND_DISPLAY: 'wayland-0', XDG_SESSION_TYPE: 'wayland' }
const ARGV = ['/opt/eqc/everquest-companion-ce', '--some-flag']

test('Windows and Mac launches are untouched', () => {
  for (const platform of ['win32', 'darwin'] as const) {
    assert.deepEqual(linuxChromiumSwitches(platform), [])
    assert.equal(needsX11Relaunch({ platform, argv: ARGV, env: WAYLAND, e2e: false }), false)
  }
})

test('Linux turns on the system voice through speech-dispatcher', () => {
  assert.deepEqual(linuxChromiumSwitches('linux'), [{ name: 'enable-speech-dispatcher' }])
})

test('a Wayland session started without the switch starts again under X11, once', () => {
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: WAYLAND, e2e: false }), true)
  assert.deepEqual(x11RelaunchArgs(ARGV), ['--some-flag', '--ozone-platform=x11'])
  // The second start carries the marker and the switch: either one stops a loop.
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { ...WAYLAND, EQ_X11_RELAUNCHED: '1' }, e2e: false }), false)
  assert.equal(
    needsX11Relaunch({ platform: 'linux', argv: [...ARGV, '--ozone-platform=x11'], env: WAYLAND, e2e: false }),
    false
  )
})

test('no relaunch on X11, under e2e, or when the player asks for Wayland', () => {
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { DISPLAY: ':0' }, e2e: false }), false)
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: WAYLAND, e2e: true }), false)
  const wayland = { ...WAYLAND, EQ_OZONE_PLATFORM: 'wayland' }
  assert.equal(wantedOzonePlatform(wayland), 'wayland')
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: wayland, e2e: false }), false)
  assert.equal(wantedOzonePlatform({}), 'x11')
})

test('the switch is read in both spellings', () => {
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform=wayland']), 'wayland')
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform', 'x11']), 'x11')
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform-hint=auto']), null)
  assert.equal(ozoneOnCommandLine(['x']), null)
})

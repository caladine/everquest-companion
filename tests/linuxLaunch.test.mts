// linuxLaunch.test.mts — the native Linux build's start: X11 for the overlays, the speech switch,
// and nothing at all on Windows or a Mac (shared/linuxLaunch.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  RELAUNCH_FRESH_MS,
  appImageRelaunch,
  appImageRunsExtracted,
  exitsAfterInstall,
  linuxChromiumSwitches,
  needsX11Relaunch,
  ozoneOnCommandLine,
  relaunchedJustNow,
  runningOzonePlatform,
  wantedOzonePlatform,
  waylandSession,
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
  const NOW = 1_800_000_000_000
  const marked = { ...WAYLAND, EQ_X11_RELAUNCH_AT: String(NOW - 1_500) }
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: marked, e2e: false, now: NOW }), false)
  assert.equal(
    needsX11Relaunch({ platform: 'linux', argv: [...ARGV, '--ozone-platform=x11'], env: WAYLAND, e2e: false }),
    false
  )
})

// Issue #62. The updater starts the new build with the old build's environment and no arguments.
test('a marker inherited from an older start does not keep the app on Wayland', () => {
  const NOW = 1_800_000_000_000
  const ask = (env: Record<string, string>): boolean => needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { ...WAYLAND, ...env }, e2e: false, now: NOW })
  assert.equal(ask({ EQ_X11_RELAUNCHED: '1' }), true, "0.1.90's marker, passed on by its updater")
  assert.equal(ask({ EQ_X11_RELAUNCH_AT: String(NOW - RELAUNCH_FRESH_MS - 1) }), true, 'a marker from an hour-old start')
  assert.equal(ask({ EQ_X11_RELAUNCH_AT: 'soon' }), true)
  assert.equal(ask({ EQ_X11_RELAUNCH_AT: '' }), true)
  assert.equal(relaunchedJustNow({ EQ_X11_RELAUNCH_AT: String(NOW) }, NOW), true)
  assert.equal(relaunchedJustNow({}, NOW), false)
})

// Issue #62, the reporter's setup: an AppImage manager's menu entry starts the file with `--ozone-platform=x11 %U`
// (the arguments of the desktop entry inside our AppImage), in a folder of its own, under a name with no version.
test('a menu entry that gives the switch itself: one start, and one extra start after an update', () => {
  const NOW = 1_800_000_000_000
  const FILE = '/home/player/AppImages/eq_legends_companion_ce.appimage'
  const PROGRAM = '/tmp/.mount_eqXYZ/everquest-companion-ce'
  const session = { ...WAYLAND, APPIMAGE: FILE, DESKTOPINTEGRATION: '1' }
  const ask = (argv: string[], env: Record<string, string>): boolean => needsX11Relaunch({ platform: 'linux', argv, env, e2e: false, now: NOW })

  // The menu entry. `%U` is dropped by the desktop; typed in a terminal it arrives as a word, and changes nothing.
  for (const argv of [[PROGRAM, '--ozone-platform=x11'], [PROGRAM, '--ozone-platform=x11', '%U'], [PROGRAM, '--ozone-platform=x11', '']]) {
    assert.equal(ask(argv, session), false, 'no second start')
    assert.equal(runningOzonePlatform(argv, session), 'x11')
    // A restart from inside the app keeps the player's own arguments.
    assert.deepEqual(appImageRelaunch('linux', argv, session), { execPath: FILE, args: argv.slice(1) })
  }

  // The updater's start: the file alone, with the environment of the build that was running. That build may itself
  // have been started by an update, and then it carries 0.1.90's marker.
  for (const old of [session, { ...session, EQ_X11_RELAUNCHED: '1' }]) {
    assert.equal(ask([PROGRAM], old), true, 'back to X11')
    const again = [PROGRAM, ...x11RelaunchArgs([PROGRAM])]
    assert.deepEqual(again.filter((a) => a.includes('ozone-platform')), ['--ozone-platform=x11'], 'the switch once')
    assert.equal(ask(again, { ...old, EQ_X11_RELAUNCH_AT: String(NOW) }), false, 'and no third start')
    assert.equal(ask(again, old), false, 'the switch alone stops it too')
  }
})

test('the launcher deletes both markers before it starts anything', () => {
  const src = readFileSync(new URL('../src/main/linuxLaunch.ts', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('export function applyLinuxLaunch'))
  const deleted = body.indexOf('Reflect.deleteProperty(process.env, RELAUNCH_ENV)')
  assert.ok(deleted > 0 && body.includes('Reflect.deleteProperty(process.env, LEGACY_RELAUNCH_ENV)'))
  assert.ok(deleted < body.indexOf('app.relaunch('), 'before the relaunch, so only the relaunch sets it again')
  assert.ok(body.indexOf('exitsAfterInstall(') < deleted, 'the install-only start exits first')
})

test('a Wayland session is known by either variable', () => {
  assert.equal(waylandSession({ WAYLAND_DISPLAY: 'wayland-0' }), true)
  assert.equal(waylandSession({ XDG_SESSION_TYPE: 'Wayland' }), true)
  assert.equal(waylandSession({ XDG_SESSION_TYPE: 'x11', DISPLAY: ':0' }), false)
  assert.equal(waylandSession({}), false)
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { XDG_SESSION_TYPE: 'wayland' }, e2e: false }), true)
})

test('the platform the process runs on is the switch, else what the session gives', () => {
  assert.equal(runningOzonePlatform([...ARGV, '--ozone-platform=x11'], WAYLAND), 'x11')
  assert.equal(runningOzonePlatform(ARGV, WAYLAND), 'wayland', 'no switch on Wayland: Electron picks Wayland, whatever is wanted')
  assert.equal(runningOzonePlatform(ARGV, { DISPLAY: ':0' }), 'x11')
  assert.equal(runningOzonePlatform([...ARGV, '--ozone-platform=wayland'], { DISPLAY: ':0' }), 'wayland')
})

test('an AppImage started unpacked says so to every start it makes', () => {
  assert.equal(appImageRunsExtracted({ APPDIR: '/tmp/appimage_extracted_0123abcd' }), true)
  assert.equal(appImageRunsExtracted({ APPDIR: '/var/tmp/appimage_extracted_0123abcd/' }), true)
  assert.equal(appImageRunsExtracted({ APPDIR: '/tmp/.mount_everquAbCdEf' }), false)
  assert.equal(appImageRunsExtracted({}), false)
})

test('a start made only to put an update in place exits, on Linux alone', () => {
  assert.equal(exitsAfterInstall('linux', { APPIMAGE_EXIT_AFTER_INSTALL: 'true' }), true)
  assert.equal(exitsAfterInstall('linux', { APPIMAGE_SILENT_INSTALL: 'true' }), false, 'the update button sets this one: that start stays')
  assert.equal(exitsAfterInstall('linux', {}), false)
  assert.equal(exitsAfterInstall('win32', { APPIMAGE_EXIT_AFTER_INSTALL: 'true' }), false)
  assert.equal(exitsAfterInstall('darwin', { APPIMAGE_EXIT_AFTER_INSTALL: 'true' }), false)
})

test('an AppImage restarts its file; everything else is left to Electron', () => {
  const env = { APPIMAGE: '/home/p/Applications/eqc.AppImage' }
  assert.deepEqual(appImageRelaunch('linux', [...ARGV, '--ozone-platform=x11'], env), {
    execPath: '/home/p/Applications/eqc.AppImage',
    args: ['--some-flag', '--ozone-platform=x11']
  })
  assert.equal(appImageRelaunch('linux', ARGV, {}), undefined)
  assert.equal(appImageRelaunch('win32', ARGV, env), undefined)
  assert.equal(appImageRelaunch('darwin', ARGV, env), undefined)
})

test('no restart of the app goes around the helper', () => {
  for (const file of ['../src/main/index.ts', '../src/main/logArchive/actions.ts']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.equal(/\bapp\.relaunch\(/.test(src.replace(/^\s*(\/\/|\*).*$/gm, '')), false, file)
    assert.match(src, /\brelaunchApp\(\)/)
  }
})

// The file name the updater is given decides whether it renames the player's file (electron-builder.yml).
test('the AppImage has no version in its name, and the release scripts name the same file', () => {
  const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
  const name = /^appImage:[\s\S]*?^ {2}artifactName: (\S+)/m.exec(read('../electron-builder.yml'))?.[1].replace('${ext}', 'AppImage')
  assert.equal(name, 'everquest-companion-ce-x86_64.AppImage')
  assert.equal(/\d+\.\d+\.\d+/.test(name), false, "electron-updater's own test for a version in the name")
  assert.match(read('../scripts/community/publish-linux.sh'), new RegExp(`^image="${name.replace(/\./g, '\\.')}"$`, 'm'))
  assert.match(read('../scripts/community/release-complete.sh'), new RegExp(`^Linux\\|${name.replace(/\./g, '\\.')}\\|`, 'm'))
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

/** Load the real config without starting Electron or a dev server. */
function configuredLaunchArgs(env: NodeJS.ProcessEnv = {}, platform: NodeJS.Platform = 'linux'): string | undefined {
  const script = `
    import { createRequire } from 'node:module';
    const require = createRequire(import.meta.url);
    require('electron-vite');
    require('@vitejs/plugin-react');
    Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)} });
    await import('./electron.vite.config.ts');
    console.log(JSON.stringify({ args: process.env.ELECTRON_CLI_ARGS }));
  `
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    encoding: 'utf8',
    env: {
      ...process.env,
      ...WAYLAND,
      NODE_ENV_ELECTRON_VITE: 'development',
      ELECTRON_CLI_ARGS: undefined,
      EQ_OZONE_PLATFORM: undefined,
      EQ_X11_RELAUNCHED: undefined,
      EQ_X11_RELAUNCH_AT: undefined,
      EQ_E2E: undefined,
      ...env
    }
  })
  return (JSON.parse(output.trim()) as { args?: string }).args
}

test('dev config selects XWayland before Electron starts, preserving forwarded arguments', () => {
  assert.equal(configuredLaunchArgs(), JSON.stringify(['--ozone-platform=x11']))
  const argv = ['--inspect=9229', '--some-flag', 'a path with spaces']
  const configured = configuredLaunchArgs({ ELECTRON_CLI_ARGS: JSON.stringify(argv) })
  assert.equal(configured, JSON.stringify([...argv, '--ozone-platform=x11']))
  assert.ok(configured)
  assert.equal(needsX11Relaunch({
    platform: 'linux', argv: JSON.parse(configured) as string[], env: WAYLAND, e2e: false
  }), false)
  assert.equal(configuredLaunchArgs({ ELECTRON_CLI_ARGS: configured }), configured)
})

test('dev config preserves explicit ozone flags and the native Wayland opt-out', () => {
  for (const argv of [['--ozone-platform=wayland'], ['--ozone-platform', 'wayland'], ['--ozone-platform=x11']]) {
    const args = JSON.stringify(argv)
    assert.equal(configuredLaunchArgs({ ELECTRON_CLI_ARGS: args }), args)
  }
  assert.equal(configuredLaunchArgs({ EQ_OZONE_PLATFORM: 'wayland' }), undefined)
})

test('dev config leaves non-Wayland sessions, other platforms, builds, and e2e alone', () => {
  for (const env of [
    { WAYLAND_DISPLAY: '', XDG_SESSION_TYPE: 'x11' },
    { NODE_ENV_ELECTRON_VITE: 'production' },
    { NODE_ENV_ELECTRON_VITE: undefined },
    { EQ_E2E: '1' }
  ]) assert.equal(configuredLaunchArgs(env), undefined)
  for (const platform of ['win32', 'darwin'] as const) {
    assert.equal(configuredLaunchArgs({}, platform), undefined)
  }
})

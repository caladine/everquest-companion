// shared/linuxLaunch.ts — HOW THE NATIVE LINUX BUILD STARTS (Linux and Mac plan, phase 1, section 3).
//
// PURE: the platform, argv and environment are handed in; main/linuxLaunch.ts applies the answer
// before `ready`. On Windows and on a Mac every answer here is "nothing", so those launches are
// unchanged.
//
// OVERLAYS NEED X11. A native Wayland window cannot place itself, cannot stay on top reliably and
// cannot read the cursor outside its own windows, and `globalShortcut` does not reach it; the
// overlays need all four. The game under Wine or Proton is an XWayland window, so the app runs as one
// too (XWayland), with Chromium's `--ozone-platform=x11`. Recent Electron picks Wayland by itself on
// a Wayland session, and it decides the platform BEFORE the main script runs, so appending the switch
// from the script would be too late: when the switch was not on the command line already (the
// AppImage's desktop entry passes it, electron-builder.yml `linux.executableArgs`), the app starts
// itself again once with it. That costs one extra start, only on a Wayland session started without
// the flag (the AppImage file opened directly).
//
// SYSTEM VOICE. Chromium speaks on Linux only through speech-dispatcher, and only with
// `--enable-speech-dispatcher`; that switch is read when speech is first used, so appending it
// before `ready` works.

/** The command-line switch that names the windowing platform. */
export const OZONE_SWITCH = 'ozone-platform'
/** The environment variable that lets a player keep native Wayland (`EQ_OZONE_PLATFORM=wayland`). */
export const OZONE_ENV = 'EQ_OZONE_PLATFORM'

/** One Chromium switch, appended with `app.commandLine.appendSwitch(name, value)`. */
export interface ChromiumSwitch {
  name: string
  value?: string
}

/** The switches the native Linux build appends before `ready`; [] on every other platform. */
export function linuxChromiumSwitches(platform: NodeJS.Platform): ChromiumSwitch[] {
  if (platform !== 'linux') return []
  return [{ name: 'enable-speech-dispatcher' }]
}

/** The windowing platform a Linux launch should run on: `x11` unless the player named another. */
export function wantedOzonePlatform(env: Readonly<Record<string, string | undefined>>): string {
  const named = env[OZONE_ENV]?.trim()
  return named !== undefined && named !== '' ? named : 'x11'
}

/** The `--ozone-platform` value already on the command line, or null. */
export function ozoneOnCommandLine(argv: readonly string[]): string | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg.startsWith(`--${OZONE_SWITCH}=`)) return arg.slice(OZONE_SWITCH.length + 3)
    if (arg === `--${OZONE_SWITCH}` && i + 1 < argv.length) return argv[i + 1]
  }
  return null
}

/**
 * Whether this launch must start itself again with `--ozone-platform=x11`: Linux, a Wayland session
 * (`WAYLAND_DISPLAY` set), the switch not already given, X11 wanted, and not an e2e run (the test
 * driver holds this process; its Xvfb display has no Wayland anyway). `relaunched` is true when this
 * process is already the second start, so a refusal can never loop.
 */
export function needsX11Relaunch(input: {
  platform: NodeJS.Platform
  argv: readonly string[]
  env: Readonly<Record<string, string | undefined>>
  e2e: boolean
}): boolean {
  const { platform, argv, env, e2e } = input
  if (platform !== 'linux' || e2e) return false
  if (!env.WAYLAND_DISPLAY?.trim()) return false
  if (env.EQ_X11_RELAUNCHED === '1') return false
  if (ozoneOnCommandLine(argv) !== null) return false
  return wantedOzonePlatform(env) === 'x11'
}

/** The arguments for the second start: this launch's own (after the executable), plus the switch. */
export function x11RelaunchArgs(argv: readonly string[]): string[] {
  return [...argv.slice(1), `--${OZONE_SWITCH}=x11`]
}

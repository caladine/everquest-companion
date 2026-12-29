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

/** The marker the first start hands the second: when it started it, in ms. Read once, then deleted (below). */
export const RELAUNCH_ENV = 'EQ_X11_RELAUNCH_AT'
/** The marker of builds up to 0.1.90. It was never deleted, so every program the app started inherited it. */
export const LEGACY_RELAUNCH_ENV = 'EQ_X11_RELAUNCHED'
/** How long the marker counts. A start takes a second or two. */
export const RELAUNCH_FRESH_MS = 60_000

type Env = Readonly<Record<string, string | undefined>>

/** Is this a Wayland session? Chromium goes by either variable, so both are read. */
export function waylandSession(env: Env): boolean {
  return Boolean(env.WAYLAND_DISPLAY?.trim()) || env.XDG_SESSION_TYPE?.trim().toLowerCase() === 'wayland'
}

/**
 * Was this process started by our own X11 relaunch a moment ago? Only a fresh time counts, and the old marker
 * (`EQ_X11_RELAUNCHED=1`) never does: the updater starts the new build with the old build's environment and no
 * arguments, so an inherited marker made that start a native Wayland one (issue #62).
 */
export function relaunchedJustNow(env: Env, now: number): boolean {
  const raw = env[RELAUNCH_ENV]?.trim()
  const at = raw === undefined || raw === '' ? Number.NaN : Number(raw)
  return Number.isFinite(at) && Math.abs(now - at) < RELAUNCH_FRESH_MS
}

/**
 * Whether this launch must start itself again with `--ozone-platform=x11`: Linux, a Wayland session, the switch
 * not already given, X11 wanted, and not an e2e run (the test driver holds this process; its Xvfb display has
 * no Wayland anyway). A process that is itself the second start (`relaunchedJustNow`) never starts a third.
 */
export function needsX11Relaunch(input: {
  platform: NodeJS.Platform
  argv: readonly string[]
  env: Env
  e2e: boolean
  now?: number
}): boolean {
  const { platform, argv, env, e2e } = input
  if (platform !== 'linux' || e2e) return false
  if (!waylandSession(env)) return false
  if (relaunchedJustNow(env, input.now ?? Date.now())) return false
  if (ozoneOnCommandLine(argv) !== null) return false
  return wantedOzonePlatform(env) === 'x11'
}

/** The arguments for the second start: this launch's own (after the executable), plus the switch. */
export function x11RelaunchArgs(argv: readonly string[]): string[] {
  return [...argv.slice(1), `--${OZONE_SWITCH}=x11`]
}

/**
 * The windowing platform this process really runs on: the switch when it was given, else what Electron picks
 * by itself, which is Wayland on a Wayland session. Not what is WANTED: a start that could not be relaunched
 * is a Wayland one, and there a window cannot place itself or say where it is.
 */
export function runningOzonePlatform(argv: readonly string[], env: Env): string {
  return ozoneOnCommandLine(argv) ?? (waylandSession(env) ? 'wayland' : 'x11')
}

// ---- THE APPIMAGE ----

/**
 * Was the AppImage started unpacked (`--appimage-extract-and-run`, for a PC without FUSE)? The AppImage's own
 * starter takes that argument and does not pass it on, so a start of the file from here (the X11 relaunch, a
 * restart, the updater) would ask for FUSE again. `APPIMAGE_EXTRACT_AND_RUN=1` says the same and is inherited.
 */
export function appImageRunsExtracted(env: Env): boolean {
  const dir = env.APPDIR?.trim().replace(/\/+$/, '') ?? ''
  return dir.slice(dir.lastIndexOf('/') + 1).startsWith('appimage_extracted_')
}

/**
 * electron-updater's install at quit runs the new AppImage and waits for it, with this variable set: the file is
 * only meant to be put in place. A build that started up there would hold the closing one open and then open by
 * itself, so it exits at once.
 */
export function exitsAfterInstall(platform: NodeJS.Platform, env: Env): boolean {
  return platform === 'linux' && env.APPIMAGE_EXIT_AFTER_INSTALL?.trim() === 'true'
}

/**
 * How a running AppImage starts itself again: the file (`APPIMAGE`), not the program inside its mount, which is
 * gone once this process exits. Undefined everywhere else: Electron's own relaunch is right there.
 */
export function appImageRelaunch(platform: NodeJS.Platform, argv: readonly string[], env: Env): { execPath: string; args: string[] } | undefined {
  const file = env.APPIMAGE?.trim()
  if (platform !== 'linux' || file === undefined || file === '') return undefined
  return { execPath: file, args: argv.slice(1) }
}

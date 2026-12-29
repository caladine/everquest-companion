// main/linuxLaunch.ts — applies shared/linuxLaunch.ts before `ready`. A no-op on Windows and Mac.

import { app } from 'electron'
import { E2E } from './e2e'
import { logError, logInfo } from './errorLog'
import {
  LEGACY_RELAUNCH_ENV,
  RELAUNCH_ENV,
  appImageRelaunch,
  appImageRunsExtracted,
  exitsAfterInstall,
  linuxChromiumSwitches,
  needsX11Relaunch,
  x11RelaunchArgs
} from '../shared/linuxLaunch'

/**
 * On Linux: start again under X11 when this is a Wayland session started without the switch
 * (returns true: the caller stops booting, this process is exiting), otherwise append the Linux
 * switches and return false. Called at module scope in index.ts, beside the graphics flags, for the
 * same before-`ready` reason.
 *
 * Two more things happen first. A start that the updater made only to put the file in place exits. And the
 * relaunch marker is read and then DELETED, so nothing this process starts later inherits it (issue #62).
 */
export function applyLinuxLaunch(): boolean {
  if (process.platform !== 'linux') return false
  try {
    if (exitsAfterInstall(process.platform, process.env)) {
      app.exit(0)
      return true
    }
    const env = { ...process.env }
    Reflect.deleteProperty(process.env, RELAUNCH_ENV)
    Reflect.deleteProperty(process.env, LEGACY_RELAUNCH_ENV)
    if (appImageRunsExtracted(env)) process.env.APPIMAGE_EXTRACT_AND_RUN = '1'
    if (needsX11Relaunch({ platform: process.platform, argv: process.argv, env, e2e: E2E, now: Date.now() })) {
      process.env[RELAUNCH_ENV] = String(Date.now())
      // An AppImage runs from a mount that goes away when this process exits; APPIMAGE is the file.
      const execPath = appImageRelaunch(process.platform, process.argv, env)?.execPath ?? process.execPath
      logInfo('[everquest-companion] Wayland session: starting again under X11 (XWayland) so the overlays can stay on top.')
      app.relaunch({ execPath, args: x11RelaunchArgs(process.argv) })
      app.exit(0)
      return true
    }
    for (const { name, value } of linuxChromiumSwitches(process.platform)) {
      if (value === undefined) app.commandLine.appendSwitch(name)
      else app.commandLine.appendSwitch(name, value)
    }
  } catch (err) {
    logError('main:linuxLaunch', err)
  }
  return false
}

/** Start the app again once this process has exited. `app.relaunch()` everywhere but in an AppImage, which starts its file. */
export function relaunchApp(): void {
  const own = appImageRelaunch(process.platform, process.argv, process.env)
  if (own === undefined) app.relaunch()
  else app.relaunch(own)
}

// main/linuxLaunch.ts — applies shared/linuxLaunch.ts before `ready`. A no-op on Windows and Mac.

import { app } from 'electron'
import { E2E } from './e2e'
import { logError, logInfo } from './errorLog'
import { linuxChromiumSwitches, needsX11Relaunch, x11RelaunchArgs } from '../shared/linuxLaunch'

/**
 * On Linux: start again under X11 when this is a Wayland session started without the switch
 * (returns true: the caller stops booting, this process is exiting), otherwise append the Linux
 * switches and return false. Called at module scope in index.ts, beside the graphics flags, for the
 * same before-`ready` reason.
 */
export function applyLinuxLaunch(): boolean {
  if (process.platform !== 'linux') return false
  try {
    if (needsX11Relaunch({ platform: process.platform, argv: process.argv, env: process.env, e2e: E2E })) {
      process.env.EQ_X11_RELAUNCHED = '1'
      // An AppImage runs from a mount that goes away when this process exits; APPIMAGE is the file.
      const appImage = process.env.APPIMAGE?.trim()
      const execPath = appImage !== undefined && appImage !== '' ? appImage : process.execPath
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

// selfUpdate.ts: can this build put a new version in place by itself? macOS takes an update only for an app signed with a
// certificate, and the Mac build has none (electron-builder.yml `mac`). It would check, download and then fail, so there
// the updater is never started and the app says so. Windows and Linux builds do update themselves.

import type { UpdateStatus } from './types'

/** Why the updater stays off for this process, or null when it runs. */
export function updaterOffReason(packaged: boolean, platform: string): 'dev' | 'mac' | null {
  if (!packaged) return 'dev'
  return platform === 'darwin' ? 'mac' : null
}

/** The sidebar's line and its hover, and the Preferences chip, while the updater is off. */
export function updatesOffWords(why: UpdateStatus['disabledWhy']): { line: string; tip: string; chip: string } {
  if (why === 'mac') {
    return {
      line: 'no automatic updates',
      tip: 'This Mac test build cannot update itself. Install new builds by hand.',
      chip: 'Mac test build - no automatic updates'
    }
  }
  return { line: 'updates off (dev)', tip: 'Only the installed app auto-updates.', chip: 'dev build - updates off' }
}

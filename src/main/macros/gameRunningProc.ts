// macros/gameRunningProc.ts — "is the game running", on Linux: the `/proc` scan (Linux and Mac plan,
// section 1). The game runs under Wine or Proton, so its process is a Linux process whose command
// line names the Windows program: `C:\users\Public\...\EverQuest Legends\eqgame.exe`, or `Z:\home\...`,
// or a Linux path, depending on the launcher. Reading `/proc/<pid>/cmdline` is plain file reads: no
// native code and no child process.
//
// WHAT COUNTS, as on Windows (presenceProtocol.ts): any `eqgame.exe` (EQ_CLIENT_EXES), or any program
// whose file sits in the game folder (the launcher too). The game folder is a Linux path inside a
// prefix (`<prefix>/drive_c/<sub>`); the process names it the Windows way, so the folder is compared
// by its part below `drive_c`, separators and case ignored.

import { readdir, readFile } from 'node:fs/promises'
import { EQ_CLIENT_EXES } from '../presenceProtocol'

/** A path lowercased with `/` separators. */
function normal(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase()
}

/** The game folder's part below the prefix's `drive_c` with a trailing `/`, or the whole folder when
 *  it is not in a prefix (lowercased, `/`). */
export function gameFolderNeedle(gameFolder: string): string {
  const folder = normal(gameFolder).replace(/\/+$/, '')
  const at = folder.lastIndexOf('/drive_c/')
  return `${at === -1 ? folder : folder.slice(at + '/drive_c'.length)}/`
}

/** Whether one process's command line (`/proc/<pid>/cmdline`: arguments split by NUL) is the game. */
export function cmdlineIsGame(cmdline: string, gameFolder: string): boolean {
  const needle = gameFolderNeedle(gameFolder)
  for (const arg of cmdline.split('\0')) {
    const path = normal(arg.trim())
    if (!path) continue
    const base = path.slice(path.lastIndexOf('/') + 1)
    if (EQ_CLIENT_EXES.has(base)) return true
    if (needle !== '/' && path.includes(needle) && path.endsWith('.exe')) return true
  }
  return false
}

/** What the scan reads; a test hands in a fake `/proc`. */
export interface ProcReader {
  listPids: () => Promise<string[]>
  readCmdline: (pid: string) => Promise<string>
}

const realProc: ProcReader = {
  listPids: async () => (await readdir('/proc')).filter((name) => /^\d+$/.test(name)),
  readCmdline: (pid) => readFile(`/proc/${pid}/cmdline`, 'utf8')
}

/**
 * True when a game process is running. A process that ends during the scan (its file is gone) is
 * skipped; REJECTS when `/proc` itself cannot be listed, so the caller refuses the write.
 */
export async function isGameRunningProc(gameFolder: string, proc: ProcReader = realProc): Promise<boolean> {
  const pids = await proc.listPids()
  for (const pid of pids) {
    let cmdline: string
    try {
      cmdline = await proc.readCmdline(pid)
    } catch {
      continue
    }
    if (cmdlineIsGame(cmdline, gameFolder)) return true
  }
  return false
}

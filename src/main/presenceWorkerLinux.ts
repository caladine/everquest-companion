// presenceWorkerLinux.ts — the Linux presence watcher's thread: presenceLinux.ts wired to a timer, the
// X server and `/proc`. Its own entry because presenceWorker.ts loads the Windows calls when it starts.

import { readFile } from 'node:fs/promises'
import { parentPort, workerData } from 'node:worker_threads'
import { isGameRunningProc } from './macros/gameRunningProc'
import { linuxPresence } from './presenceLinux'
import { WATCHER_STOP_MESSAGE, type PresenceWorkerInit } from './presenceProtocol'
import { connectX11 } from './x11Client'
import { wantedOzonePlatform } from '../shared/linuxLaunch'

const port = parentPort

const presence = linuxPresence(workerData as PresenceWorkerInit, {
  say: (line) => port?.postMessage(line),
  // Kept on native Wayland by the player: this app's windows are not X11 ones, so X11 positions do not fit them.
  connect: (ended) => {
    if (wantedOzonePlatform(process.env) === 'x11') return connectX11(process.env, ended)
    ended('not asked: the app was started for native Wayland')
    return Promise.resolve(null)
  },
  gameRunning: (root) => isGameRunningProc(root),
  cmdline: (pid) => readFile(`/proc/${String(pid)}/cmdline`, 'utf8'),
  now: () => performance.now()
})

let timer: NodeJS.Timeout | null = null

function arm(): void {
  if (timer) clearInterval(timer)
  timer = setInterval(() => void presence.tick(), presence.period())
}

port?.on('message', (msg: unknown) => {
  if (msg === WATCHER_STOP_MESSAGE) {
    if (timer) clearInterval(timer)
    presence.stop()
    port.close()
  } else if (typeof msg === 'string' && presence.receive(msg)) arm()
})
arm()
void presence.tick()

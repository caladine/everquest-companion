// macWatcher.ts: the presence watcher on a Mac. It does one thing: the hot-zone hit test, so the pin of a locked
// overlay can be reached. Never run on a Mac by us yet.
//
// IT SAYS NOTHING ABOUT THE GAME, because it cannot see it: which programs run, and which one is in front, need macOS
// calls the app does not have. Nothing said means main keeps "not looked yet" (INITIAL_PRESENCE), so overlays never hide
// on a guess, and the cursor ring, which needs the game's window, stays away.
//
// NOT A THREAD, as on Windows and Linux: the pointer comes from Electron's `screen`, which only the main process has. It
// answers to the same calls presence.ts makes on a thread, and says the same lines (presenceProtocol.ts).

import { EventEmitter } from 'node:events'
import { makeHover } from './presenceHover'
import { WATCHER_HEARTBEAT_MS, WATCHER_STOP_MESSAGE } from './presenceProtocol'

/** The pointer look, while a locked overlay has a hot zone. The Linux watcher's pace. */
export const MAC_POINTER_MS = 30

/** What presence.ts uses of a watcher; a worker thread has all of it. */
export interface PresenceWatcher {
  on: ((event: 'message', cb: (chunk: unknown) => void) => unknown) &
    ((event: 'error', cb: (err: unknown) => void) => unknown) &
    ((event: 'exit', cb: (code: number) => void) => unknown)
  once: (event: 'exit', cb: (code: number) => void) => unknown
  removeAllListeners: () => unknown
  postMessage: (line: string) => void
  unref: () => void
}

/** Start one. `pointer` is the cursor in the units the zones are in: on a Mac both are Electron's own. */
export function startMacWatcher(pointer: () => { x: number; y: number }): PresenceWatcher {
  const events = new EventEmitter()
  const hover = makeHover((line) => events.emit('message', line))
  let look: NodeJS.Timeout | null = null
  // Half the pace main expects, so a late timer is never taken for a stuck watcher.
  const beat = setInterval(() => events.emit('message', 'H'), WATCHER_HEARTBEAT_MS / 2)
  beat.unref()

  const pause = (): void => {
    if (look) clearInterval(look)
    look = null
  }
  const sample = (): void => {
    const at = pointer()
    hover.point.x = at.x
    hover.point.y = at.y
    hover.test(true)
  }

  return {
    on: (event: string, cb: (value: never) => void) => events.on(event, cb as (value: unknown) => void),
    once: (event, cb) => events.once(event, cb),
    removeAllListeners: () => events.removeAllListeners(),
    postMessage(line) {
      if (line === WATCHER_STOP_MESSAGE) {
        pause()
        clearInterval(beat)
        setImmediate(() => events.emit('exit', 0))
        return
      }
      if (!hover.apply(line)) return
      pause()
      if (!hover.active()) return
      look = setInterval(sample, MAC_POINTER_MS)
      look.unref()
    },
    // Both timers already are: neither may keep a quitting app open.
    unref: () => undefined
  }
}

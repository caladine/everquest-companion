// presenceLinux.ts — the presence watcher's loop on Linux (Linux and Mac plan, phase 2). It says the
// same lines as presenceWorker.ts does on Windows (presenceProtocol.ts), so main folds them unchanged.
//
//   * GAME RUNNING: `/proc/<pid>/cmdline`, the scan the Macros tab uses (macros/gameRunningProc.ts).
//   * GAME IN FRONT: the X server's `_NET_ACTIVE_WINDOW`. The game under Wine or Proton is an X11
//     window (through XWayland on a Wayland desktop), and so are this app's own.
//   * THE POINTER: `QueryPointer`, for a locked overlay's pin, and XFIXES for a hidden cursor (the ring).
//
// ONLY WHAT WAS SEEN IS SAID. No X server, or a window manager that names no active window: no `F` line
// is sent, and main keeps "the game is in front" (INITIAL_PRESENCE), so nothing hides on a guess.
//
// NO ACTIVE WINDOW MEANS TWO THINGS. For a moment during any switch, and for as long as a native Wayland
// app is in front (the X server cannot see that app). So it counts as "another app" only when it lasts
// NOBODY_LOOKS looks, and only after an active window was seen once.

import { cmdlineIsGame } from './macros/gameRunningProc'
import { makeHover } from './presenceHover'
import { EQ_CLIENT_EXES, type PresenceWorkerInit } from './presenceProtocol'
import type { X11Client } from './x11Client'

/** The pointer look, while a locked overlay or the cursor ring needs it. */
export const POINTER_MS = 30
/** The active-window look. */
export const FOREGROUND_MS = 160
/** Empty looks in a row before "nothing in front" reads as "another app". */
export const NOBODY_LOOKS = 3
/** How long to wait before asking for the X server again. */
export const X_RETRY_MS = 30_000
/** The process id said for an app the X server cannot name. Never 0: main reads that as "in between". */
const OTHER_APP = -1
/** The path said for the game's window, whatever launcher started it: main knows it by this name. */
const GAME_EXE = [...EQ_CLIENT_EXES][0]

export interface LinuxPresenceDeps {
  say: (line: string) => void
  connect: () => Promise<X11Client | null>
  /** Is the game running? Rejects when the process list cannot be read. */
  gameRunning: (eqRoot: string) => Promise<boolean>
  /** One process's command line; rejects when it is gone. */
  cmdline: (pid: number) => Promise<string>
  now: () => number
}

export interface LinuxPresence {
  /** One turn of the loop. Turns never overlap: one started while another runs does nothing. */
  tick: () => Promise<void>
  /** How long until the next turn. */
  period: () => number
  /** A line from main: hot zones. True when the period changed. */
  receive: (line: string) => boolean
  stop: () => void
}

/** `WM_CLASS` (`instance\0class\0`) names the program under plain Wine: `eqgame.exe`. */
export function classIsGame(value: string): boolean {
  return value.split('\0').some((part) => EQ_CLIENT_EXES.has(part.trim().toLowerCase()))
}

const oneLine = (s: string): string => s.replace(/[\r\n\0]/g, ' ')

export function linuxPresence(init: PresenceWorkerInit, deps: LinuxPresenceDeps): LinuxPresence {
  const { say } = deps
  const hover = makeHover(say)
  let x: X11Client | null = null
  let nextConnect = 0
  let nextRun = 0
  let nextLook = 0
  let busy = false
  let stopped = false
  let lastRun: boolean | null = null
  let lastCursor: boolean | null = null
  let lastFront = ''
  let seenActive = false
  let nobody = 0

  const watching = (): boolean => init.watchCursor || hover.active()

  async function server(): Promise<X11Client | null> {
    if (x?.alive() === true) return x
    x = null
    if (deps.now() < nextConnect) return null
    nextConnect = deps.now() + X_RETRY_MS
    x = await deps.connect().catch(() => null)
    if (stopped) x?.close()
    return stopped ? null : x
  }

  async function runningLook(): Promise<void> {
    if (deps.now() < nextRun) return
    nextRun = deps.now() + init.runningPollMs
    // A list that cannot be read is not "the game closed": the last answer stands.
    const running = await deps.gameRunning(init.eqRootWithSep).catch(() => null)
    if (stopped) return
    if (running !== null && running !== lastRun) {
      lastRun = running
      say(`R|${running ? '1' : '0'}`)
    }
    say('H')
  }

  async function pointerLook(c: X11Client): Promise<void> {
    const [at, drawn] = await Promise.all([c.pointer(), c.cursorDrawn()])
    if (stopped) return
    hover.point.x = at?.x ?? Number.NaN
    hover.point.y = at?.y ?? Number.NaN
    const showing = drawn ?? true
    if (init.watchCursor && showing !== lastCursor) {
      lastCursor = showing
      say(`C|${showing ? '1' : '0'}`)
    }
    // A lost pointer is over none of our windows, whatever its last known place says.
    if (hover.active()) hover.test(showing && at?.lost !== true)
  }

  async function text(c: X11Client, window: number, name: string): Promise<string> {
    return (await c.property(window, await c.atom(name)))?.value.toString('utf8') ?? ''
  }

  async function describe(c: X11Client, window: number): Promise<string | null> {
    const [pidValue, wmClass, netName, bounds] = await Promise.all([
      c.atom('_NET_WM_PID').then((a) => c.property(window, a)),
      text(c, window, 'WM_CLASS'),
      text(c, window, '_NET_WM_NAME'),
      c.bounds(window)
    ])
    if (bounds === null) return null // closed meanwhile: the next look sees what took its place
    const title = netName === '' ? await text(c, window, 'WM_NAME') : netName
    const pid = pidValue?.value.length === 4 ? pidValue.value.readUInt32LE(0) : 0
    const command = pid === 0 ? '' : await deps.cmdline(pid).catch(() => '')
    const game = classIsGame(wmClass) || cmdlineIsGame(command, init.eqRootWithSep)
    // Any other program is named by its own path, so a browser tab titled "EverQuest" is not the game.
    const path = game ? GAME_EXE : command.split('\0')[0]
    return ['F', pid === 0 ? OTHER_APP : pid, bounds.x, bounds.y, bounds.width, bounds.height, oneLine(path).replace(/\|/g, ' '), oneLine(title)].join('|')
  }

  async function frontLook(c: X11Client): Promise<void> {
    if (deps.now() < nextLook) return
    nextLook = deps.now() + FOREGROUND_MS - POINTER_MS / 2
    const active = await c.property(c.root, await c.atom('_NET_ACTIVE_WINDOW'))
    const window = active?.value.length === 4 ? active.value.readUInt32LE(0) : 0
    let line: string | null = null
    if (window !== 0) {
      seenActive = true
      nobody = 0
      line = await describe(c, window)
    } else if (seenActive && c.alive() && ++nobody >= NOBODY_LOOKS) {
      line = `F|${String(OTHER_APP)}|0|0|0|0|other|`
    }
    if (stopped || line === null || line === lastFront) return
    lastFront = line
    say(line)
  }

  return {
    async tick() {
      if (busy || stopped) return
      busy = true
      try {
        await runningLook()
        const c = await server()
        if (c === null) return
        if (watching()) await pointerLook(c)
        await frontLook(c)
      } finally {
        busy = false
      }
    },
    period: () => (watching() ? POINTER_MS : FOREGROUND_MS),
    receive: (line) => hover.apply(line),
    stop() {
      stopped = true
      x?.close()
    }
  }
}


// resizeSync.ts - a fast drag of a window's edge follows the pointer on a Wayland desktop with XWayland (issue #62).
//
// KWin asks a window that has a `_NET_WM_SYNC_REQUEST_COUNTER` for an answer at every step of a resize, drops the pointer's
// moves until it comes, and gives up after 10 seconds. Chromium answers late or not at all, so a fast drag stopped short.
// A window without the counter is resized at once. The price: during a fast drag its picture trails the frame.
//
// BEFORE THE FIRST SHOWING. KWin reads the counter once, when it starts to manage the window (`X11Window::getSyncCounter`,
// 6.8.4), which is when the window is mapped. It asks nothing of WM_PROTOCOLS there, so that list is left alone.
// Electron maps over a connection of its own, so the delete is waited for (a round trip) before a window is shown.
//
// IT NEVER KEEPS A WINDOW AWAY. The work starts when the window is made, long before its first paint. A showing waits at
// most `SHOW_WAIT_MS` for it, and with no X server, or a slow one, the window is shown with its counter, as before.
//
// KDE WITH XWAYLAND ONLY. Nobody showed the trouble on another desktop, where a player would get the trailing picture alone.
// There, on a plain X11 desktop, on native Wayland, on Windows and on a Mac nothing is changed and nothing waits.

import type { BrowserWindow } from 'electron'
import { logInfo } from './errorLog'
import { runsOnX11 } from './overlayWindowType'
import { connectX11, type X11Client } from './x11Client'

/** `EQ_KEEP_RESIZE_SYNC=1` leaves the counter where it is. */
export const KEEP_SYNC_ENV = 'EQ_KEEP_RESIZE_SYNC'
/** The longest a first showing waits. */
export const SHOW_WAIT_MS = 300
/** A new window reaches the server a moment after Electron made it: how often, and how many times, it is looked for. */
export const LOOK_MS = 20
export const LOOKS = 100

const COUNTER = '_NET_WM_SYNC_REQUEST_COUNTER'

type Env = Readonly<Record<string, string | undefined>>

/** Is this a KDE session? Either variable will do, so one that is missing does not turn the fix off. */
function onKde(env: Env): boolean {
  const desktops = (env.XDG_CURRENT_DESKTOP ?? '').split(':').map((d) => d.trim().toUpperCase())
  return desktops.includes('KDE') || env.KDE_FULL_SESSION?.trim().toLowerCase() === 'true'
}

/** Why the counter is left alone on a Linux desktop under X11, or null when it may be deleted. */
export function whyKept(env: Env): string | null {
  const keep = env[KEEP_SYNC_ENV]?.trim() ?? ''
  if (keep !== '' && keep !== '0') return `${KEEP_SYNC_ENV} is set`
  return onKde(env) ? null : 'this desktop is not KDE'
}

/** May the counter be deleted here? Whether the server is an XWayland is asked of the server itself. */
export function dropsResizeSync(platform: string = process.platform, onX11 = runsOnX11(), env: Env = process.env): boolean {
  return platform === 'linux' && onX11 && whyKept(env) === null
}

interface Waiting {
  shows: (() => void)[]
  timer: NodeJS.Timeout | null
}

interface Link {
  x: X11Client
  counter: number
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export class ResizeSync {
  /** The windows whose counter is still being deleted, and the showings that wait for it. */
  private readonly waiting = new Map<number, Waiting>()
  private link: Promise<Link | null> | null = null
  private plainX11 = false
  private told = false

  constructor(
    private readonly connect: () => Promise<X11Client | null>,
    private readonly say: (text: string) => void
  ) {}

  /** Start deleting a new window's counter. */
  drop(window: number): void {
    if (this.plainX11 || this.waiting.has(window)) return
    this.waiting.set(window, { shows: [], timer: null })
    const done = (): void => this.release(window)
    this.work(window).then(done, done)
  }

  /** Run `show` once the counter is gone, or after `SHOW_WAIT_MS`; at once when nothing is being deleted. */
  beforeShow(window: number, show: () => void): void {
    const wait = this.waiting.get(window)
    if (wait === undefined) {
      show()
      return
    }
    wait.shows.push(show)
    wait.timer ??= setTimeout(() => {
      this.say('fast resize: the X server took too long, so a window opens without it')
      this.release(window)
    }, SHOW_WAIT_MS)
  }

  private release(window: number): void {
    const wait = this.waiting.get(window)
    if (wait === undefined) return
    this.waiting.delete(window)
    if (wait.timer !== null) clearTimeout(wait.timer)
    for (const show of wait.shows) show()
  }

  private async work(window: number): Promise<void> {
    const link = await this.connected()
    if (link === null) return
    const { x, counter } = link
    for (let i = 0; i < LOOKS && x.alive() && this.waiting.has(window); i++) {
      if ((await x.property(window, counter)) === null) {
        await pause(LOOK_MS)
        continue
      }
      // Shown meanwhile: the desktop has read it, and it stays whole.
      if (!this.waiting.has(window)) return
      await x.deleteProperty(window, counter)
      if (x.alive() && !this.told) {
        this.told = true
        this.say(`fast resize: on (XWayland). ${KEEP_SYNC_ENV}=1 turns it off`)
      }
      return
    }
  }

  /** The one connection, made again when it was lost. */
  private async connected(): Promise<Link | null> {
    this.link ??= this.open()
    const link = await this.link
    if (link?.x.alive() === true) return link
    this.link = null
    return null
  }

  private async open(): Promise<Link | null> {
    const x = await this.connect().catch(() => null)
    if (x === null) return null
    const xwayland = await x.hasExtension('XWAYLAND')
    const counter = xwayland === true ? await x.atom(COUNTER) : 0
    if (counter !== 0) return { x, counter }
    if (xwayland === false) this.plainX11 = true
    x.close()
    return null
  }
}

const say = (text: string): void => logInfo('[everquest-companion]', text)
const resizeSync = new ResizeSync(() => connectX11(process.env), say)
let toldOff = false

const idOf = (w: BrowserWindow): number => w.getNativeWindowHandle().readUInt32LE(0)

/** Call right after a window the desktop manages, and lets the player resize, is made. */
export function dropResizeSync(w: BrowserWindow): void {
  if (dropsResizeSync()) {
    resizeSync.drop(idOf(w))
    return
  }
  if (toldOff || process.platform !== 'linux' || !runsOnX11()) return
  toldOff = true
  say(`fast resize: off, ${whyKept(process.env) ?? ''}`)
}

/** Every call that may show such a window for the first time goes through here. At once everywhere but on KDE with XWayland. */
export function beforeFirstShow(w: BrowserWindow, show: () => void): void {
  if (!dropsResizeSync()) {
    show()
    return
  }
  resizeSync.beforeShow(idOf(w), () => {
    if (!w.isDestroyed()) show()
  })
}

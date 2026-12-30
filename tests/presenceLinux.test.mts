// presenceLinux.test.mts — what the Linux watcher says (src/main/presenceLinux.ts), folded by the same
// rules the app uses, on a pretend desktop.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classIsGame, FOREGROUND_MS, linuxPresence, NOBODY_LOOKS, POINTER_MS, X_RETRY_MS, type LinuxPresence } from '../src/main/presenceLinux'
import { encodeHoverZones, foregroundSide, parsePresenceLine, type PresenceRecord } from '../src/main/presenceProtocol'
import { byCorners } from '../src/shared/screenCorners'
import { secretsAreSafe } from '../src/shared/secretBackend'
import { setWindowSeen } from '../src/main/windowSeen'
import type { X11Client } from '../src/main/x11Client'

const ROOT = '/home/pat/.wine/drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
const EQ = 'C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\eqgame.exe'
const OWN = 4000

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

interface Win {
  pid?: number
  wmClass?: string
  title?: string
}

/** A pretend desktop: windows by id, which one is active, the pointer, and the clock. */
class Desk {
  windows: Record<number, Win> = {}
  commands: Record<number, string> = {}
  active: number | null = 0
  pointer = { x: 0, y: 0 }
  drawn: boolean | null = true
  running: boolean | Error = true
  up = true
  connects = 0
  clock = 0
  lines: string[] = []

  private client(): X11Client {
    const names = ['', '_NET_ACTIVE_WINDOW', '_NET_WM_PID', 'WM_CLASS', '_NET_WM_NAME', 'WM_NAME']
    const u32 = (n: number): Buffer => {
      const b = Buffer.alloc(4)
      b.writeUInt32LE(n)
      return b
    }
    return {
      root: 1,
      alive: () => this.up,
      atom: (name) => Promise.resolve(names.indexOf(name)),
      property: (window, atom) => {
        const w = this.windows[window]
        const value = (): Buffer | null => {
          if (atom === 1) return this.active === null ? null : u32(this.active)
          if (atom === 2) return w?.pid === undefined ? null : u32(w.pid)
          if (atom === 3) return w?.wmClass === undefined ? null : Buffer.from(w.wmClass)
          return w?.title === undefined ? null : Buffer.from(w.title)
        }
        const v = this.up ? value() : null
        return Promise.resolve(v === null ? null : { format: 8, value: v })
      },
      bounds: (window) => Promise.resolve(window in this.windows ? { x: 10, y: 20, width: 1920, height: 1080 } : null),
      shape: () => Promise.resolve(null),
      pointer: () => Promise.resolve(this.pointer),
      cursorDrawn: () => Promise.resolve(this.drawn),
      focus: () => Promise.resolve(),
      addState: () => Promise.resolve(),
      close: () => undefined
    }
  }

  watch(watchCursor = false): LinuxPresence {
    return linuxPresence(
      { eqRootWithSep: `${ROOT}\\`, runningPollMs: 5_000, tickMs: 1, foregroundEveryTicks: 1, watchCursor },
      {
        say: (line) => this.lines.push(line),
        connect: () => {
          this.connects += 1
          return Promise.resolve(this.up ? this.client() : null)
        },
        gameRunning: () => (this.running instanceof Error ? Promise.reject(this.running) : Promise.resolve(this.running)),
        cmdline: (pid) => (pid in this.commands ? Promise.resolve(this.commands[pid]) : Promise.reject(new Error('gone'))),
        now: () => this.clock
      }
    )
  }

  /** Run `n` turns and hand back what was said, heartbeats left out. */
  async turns(p: LinuxPresence, n = 1): Promise<PresenceRecord[]> {
    const from = this.lines.length
    for (let i = 0; i < n; i++) {
      await p.tick()
      this.clock += p.period()
    }
    return this.lines.slice(from).filter((l) => l !== 'H').map((l) => {
      const rec = parsePresenceLine(l)
      assert.ok(rec, `main can read "${l}"`)
      return rec
    })
  }
}

const side = (rec: PresenceRecord | undefined): string => {
  assert.equal(rec?.t, 'fg')
  return rec?.t === 'fg' ? foregroundSide(rec, { pid: OWN, appWindowFocused: false }, ROOT) : ''
}

test('the game in front is the game, however it was started; everything else is not', async () => {
  const d = new Desk()
  d.commands = { 10: `${EQ}\0patchme\0`, 11: '/usr/bin/firefox\0', 12: 'Z:\\opt\\proton\\wine64-preloader\0' }
  d.windows = {
    1: { pid: 10, wmClass: 'steam_app_3912345678\0steam_app_3912345678\0', title: 'EverQuest Legends' },
    2: { pid: 11, wmClass: 'Navigator\0firefox\0', title: 'EverQuest Legends Wiki | eqlwiki\nHome' },
    3: { pid: 12, wmClass: 'eqgame.exe\0eqgame.exe\0', title: 'EverQuest' },
    4: { pid: OWN, wmClass: 'eq\0EQ\0', title: 'Fight' },
    5: { title: 'EverQuest Legends' }
  }
  const p = d.watch()
  const seen: string[] = []
  for (const w of [1, 2, 3, 4, 5]) {
    d.active = w
    seen.push(side((await d.turns(p)).find((r) => r.t === 'fg')))
  }
  assert.deepEqual(seen, ['eq', 'other', 'eq', 'own-accessory', 'eq'])
  assert.equal(classIsGame('eqgame.exe\0'), true)
  assert.equal(classIsGame('noteqgame.exe\0'), false)
})

test('a brief empty moment says nothing; one that lasts is another app (a Wayland window)', async () => {
  const d = new Desk()
  d.windows = { 1: { wmClass: 'eqgame.exe\0eqgame.exe\0' } }
  d.active = 1
  const p = d.watch()
  await d.turns(p)
  d.active = 0
  assert.deepEqual(await d.turns(p, NOBODY_LOOKS - 1), [])
  const said = await d.turns(p, 3)
  assert.equal(said.length, 1, 'once')
  assert.equal(side(said[0]), 'other')
  d.active = 1
  assert.equal(side((await d.turns(p))[0]), 'eq')
})

test('nothing in front is never said when the desktop never named an active window, or there is no X server', async () => {
  for (const active of [0, null]) {
    const d = new Desk()
    d.active = active
    assert.deepEqual((await d.turns(d.watch(), 10)).map((r) => r.t), ['run'])
  }
  const off = new Desk()
  off.up = false
  const p = off.watch()
  assert.deepEqual(await off.turns(p, 5), [{ t: 'run', running: true }])
  assert.equal(off.connects, 1, 'the server is not asked for on every turn')
  off.clock += X_RETRY_MS
  await off.turns(p)
  assert.equal(off.connects, 2)
})

test('a lost X server does not read as another app', async () => {
  const d = new Desk()
  d.windows = { 1: { wmClass: 'eqgame.exe\0eqgame.exe\0' } }
  d.active = 1
  const p = d.watch()
  await d.turns(p)
  d.up = false
  assert.deepEqual(await d.turns(p, 6), [])
})

test('running is said when it changes, and an unreadable process list keeps the last answer', async () => {
  const d = new Desk()
  const p = d.watch()
  assert.deepEqual(await d.turns(p), [{ t: 'run', running: true }])
  d.running = new Error('no /proc')
  d.clock += 5_000
  assert.deepEqual(await d.turns(p), [])
  d.running = false
  d.clock += 5_000
  assert.deepEqual(await d.turns(p), [{ t: 'run', running: false }])
  assert.equal(d.lines.filter((l) => l === 'H').length, 3, 'a heartbeat each time')
})

test('a locked overlay hears the pointer come and go, and the pointer is read only while one asks', async () => {
  const d = new Desk()
  const p = d.watch()
  assert.equal(p.period(), FOREGROUND_MS)
  assert.equal(p.receive(encodeHoverZones('fight', [{ x: 100, y: 100, width: 50, height: 20 }])), true)
  assert.equal(p.period(), POINTER_MS)
  const hovers = async (): Promise<PresenceRecord[]> => (await d.turns(p, 2)).filter((r) => r.t === 'hover')
  assert.deepEqual(await hovers(), [{ t: 'hover', key: 'fight', inside: false }])
  d.pointer = { x: 120, y: 110 }
  assert.deepEqual(await hovers(), [{ t: 'hover', key: 'fight', inside: true }])
  d.drawn = false // mouselook: a hidden pointer is over nothing
  assert.deepEqual(await hovers(), [{ t: 'hover', key: 'fight', inside: false }])
  assert.equal(p.receive('Z|fight'), true)
  assert.equal(p.period(), FOREGROUND_MS)
})

test('the cursor is reported only while the ring is on; a server that cannot say means it is drawn', async () => {
  const d = new Desk()
  const p = d.watch(true)
  const cursor = async (): Promise<PresenceRecord[]> => (await d.turns(p)).filter((r) => r.t === 'cursor')
  assert.deepEqual(await cursor(), [{ t: 'cursor', visible: true }])
  d.drawn = false
  assert.deepEqual(await cursor(), [{ t: 'cursor', visible: false }])
  d.drawn = null
  assert.deepEqual(await cursor(), [{ t: 'cursor', visible: true }])
})

test('after a stop nothing more is said', async () => {
  const d = new Desk()
  const p = d.watch()
  const turn = p.tick()
  p.stop()
  await turn
  assert.deepEqual(d.lines, [])
})

test('a rectangle is converted by its corners', () => {
  assert.deepEqual(byCorners({ x: 100, y: 50, width: 200, height: 100 }, (p) => ({ x: p.x * 1.5, y: p.y * 1.5 })), { x: 150, y: 75, width: 300, height: 150 })
})

test('a secret is kept on Linux only through a real keyring; Windows and macOS are unchanged', () => {
  const safe = (platform: string, backend: string, available = true, e2e = false): boolean => secretsAreSafe({ platform, backend, available, e2e })
  assert.equal(safe('linux', 'basic_text'), false)
  assert.equal(safe('linux', 'unknown'), false)
  assert.equal(safe('linux', 'gnome_libsecret'), true)
  assert.equal(safe('linux', 'kwallet6'), true)
  assert.equal(safe('linux', 'gnome_libsecret', false), false)
  assert.equal(safe('linux', 'basic_text', true, true), true, 'a test machine')
  assert.equal(safe('win32', ''), true)
  assert.equal(safe('win32', '', false), false)
  assert.equal(safe('darwin', ''), true)
})

test('an unseen window: opacity on Windows, exactly as before; an empty shape on Linux, where opacity does nothing', () => {
  const calls = (platform: string, seen: boolean): unknown[] => {
    const got: unknown[] = []
    setWindowSeen({ setOpacity: (o) => got.push(o), setShape: (r) => got.push(r) }, seen, platform)
    return got
  }
  assert.deepEqual([calls('win32', false), calls('win32', true)], [[0], [1]])
  const shape = (seen: boolean): Rect => (calls('linux', seen) as Rect[][])[0][0]
  const [whole, cut] = [shape(true), shape(false)]
  assert.ok(whole.x === 0 && whole.y === 0 && whole.width >= 7680 && whole.height >= 4320, 'the whole window, at any size (an empty list leaves nothing on X11)')
  assert.ok(cut.x + cut.width <= 0 && cut.y + cut.height <= 0, 'the only piece left is outside the window')
})

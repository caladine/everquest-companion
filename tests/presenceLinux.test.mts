// presenceLinux.test.mts — what the Linux watcher says (src/main/presenceLinux.ts), folded by the same
// rules the app uses, on a pretend desktop.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classIsGame, FOREGROUND_MS, linuxPresence, NOBODY_LOOKS, POINTER_MS, X_LOST_RETRY_MS, X_RETRY_MS, type LinuxPresence } from '../src/main/presenceLinux'
import { NOTE_LIMIT, NOTE_SETTLE_MS, NOTE_WINDOW_MS, POINTER_STILL_MS } from '../src/main/presenceLinuxLog'
import { encodeHoverZones, encodeNote, foregroundSide, parsePresenceLine, type PresenceRecord } from '../src/main/presenceProtocol'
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
  pointer: { x: number; y: number } | null = { x: 0, y: 0 }
  drawn: boolean | null = true
  running: boolean | Error = true
  up = true
  connects = 0
  /** When each connection was asked for. */
  asked: number[] = []
  /** Connections open now. */
  open = 0
  /** Every new connection ends as soon as it is made. */
  dying = false
  /** The cursor question throws. */
  broken = false
  private ended: ((reason: string) => void) | null = null
  clock = 0
  lines: string[] = []

  /** The live connection goes away, as when XWayland restarts. */
  drop(reason = 'the server closed it'): void {
    const tell = this.ended
    this.ended = null
    if (tell === null) return
    this.open -= 1
    tell(reason)
  }

  private client(ended: (reason: string) => void): X11Client {
    this.ended = ended
    this.open += 1
    const names = ['', '_NET_ACTIVE_WINDOW', '_NET_WM_PID', 'WM_CLASS', '_NET_WM_NAME', 'WM_NAME']
    const u32 = (n: number): Buffer => {
      const b = Buffer.alloc(4)
      b.writeUInt32LE(n)
      return b
    }
    return {
      root: 1,
      alive: () => this.up && this.ended === ended,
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
      cursorDrawn: () => (this.broken ? Promise.reject(new RangeError('/home/pat/secret')) : Promise.resolve(this.drawn)),
      deleteProperty: () => Promise.resolve(),
      hasExtension: () => Promise.resolve(false),
      focus: () => Promise.resolve(),
      addState: () => Promise.resolve(),
      close: () => {
        if (this.ended !== ended) return
        this.ended = null
        this.open -= 1
      }
    }
  }

  watch(watchCursor = false): LinuxPresence {
    return linuxPresence(
      { eqRootWithSep: `${ROOT}\\`, runningPollMs: 5_000, tickMs: 1, foregroundEveryTicks: 1, watchCursor },
      {
        say: (line) => this.lines.push(line),
        connect: (ended) => {
          this.connects += 1
          this.asked.push(this.clock)
          if (!this.up) ended('ENOENT')
          const made = this.up ? this.client(ended) : null
          if (this.dying) this.drop()
          return Promise.resolve(made)
        },
        gameRunning: () => (this.running instanceof Error ? Promise.reject(this.running) : Promise.resolve(this.running)),
        cmdline: (pid) => (pid in this.commands ? Promise.resolve(this.commands[pid]) : Promise.reject(new Error('gone'))),
        now: () => this.clock
      }
    )
  }

  /** Turns until this much time has passed. */
  async pass(p: LinuxPresence, ms: number): Promise<void> {
    for (const end = this.clock + ms; this.clock < end; this.clock += p.period()) await p.tick()
  }

  /** The notes for the dev log since the last call. */
  notes(): string[] {
    const all = this.lines.filter((l) => l.startsWith('N|')).map((l) => l.slice(2))
    return all.slice(this.read, (this.read = all.length))
  }
  private read = 0

  /** Run `n` turns and hand back what was said, heartbeats and notes for the log left out. */
  async turns(p: LinuxPresence, n = 1): Promise<PresenceRecord[]> {
    const from = this.lines.length
    for (let i = 0; i < n; i++) {
      await p.tick()
      this.clock += p.period()
    }
    return this.lines.slice(from).filter((l) => l !== 'H' && !l.startsWith('N|')).map((l) => {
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

const ZONE = encodeHoverZones('fight', [{ x: 100, y: 100, width: 50, height: 20 }])

test('no X server: asked every 30 s, and said once', async () => {
  const d = new Desk()
  d.up = false
  const p = d.watch()
  await d.pass(p, X_RETRY_MS * 4)
  assert.ok(d.asked.length >= 4 && d.asked.length <= 5, String(d.asked.length))
  for (let i = 1; i < d.asked.length; i++) assert.ok(d.asked[i] - d.asked[i - 1] >= X_RETRY_MS)
  assert.deepEqual(d.notes(), ['X server: no connection (ENOENT)'])
})

test('a lost connection is asked for again after a second, and the loss and the return are said', async () => {
  const d = new Desk()
  const p = d.watch()
  await d.pass(p, 5_000)
  assert.deepEqual(d.notes(), ['X server: connected'])
  d.drop('no answer in 2 s')
  const lostAt = d.clock
  await d.pass(p, 3_000)
  assert.equal(d.connects, 2)
  const waited = d.asked[1] - lostAt
  assert.ok(waited >= X_LOST_RETRY_MS && waited <= X_LOST_RETRY_MS + 2 * FOREGROUND_MS, String(waited))
  assert.deepEqual(d.notes(), ['X server: connection lost (no answer in 2 s)', 'X server: connected'])
  assert.equal(d.open, 1)
  p.stop()
  assert.equal(d.open, 0, 'closed with the watcher')
})

test('connections that die at once are asked for ever more slowly, up to 30 s, and do not fill the log', async () => {
  const d = new Desk()
  const p = d.watch()
  d.dying = true
  await d.pass(p, NOTE_WINDOW_MS - 60_000)
  const gaps = d.asked.slice(1).map((at, i) => at - d.asked[i])
  for (const [i, least] of [1, 2, 4, 8, 16, 30, 30].entries()) assert.ok(gaps[i] >= least * 1_000 && gaps[i] <= least * 1_000 + 2 * FOREGROUND_MS, `${String(i)}: ${String(gaps[i])}`)
  assert.equal(d.open, 0, 'none is left open')
  assert.equal(d.notes().length, NOTE_LIMIT)
  d.dying = false
  await d.pass(p, NOTE_WINDOW_MS)
  const late = d.notes()
  assert.match(late.at(-1) ?? '', /^X server: connected \(\d+ earlier changes not logged\)$/, 'the state it ended in is still said')
  d.drop()
  const lostAt = d.clock
  await d.pass(p, 3_000)
  assert.ok((d.asked.at(-1) ?? 0) - lostAt <= X_LOST_RETRY_MS + 2 * FOREGROUND_MS, 'one that lasted starts from a second again')
})

test('a server that stays away after a loss is asked for ever more slowly', async () => {
  const d = new Desk()
  const p = d.watch()
  await d.pass(p, 1_000)
  d.up = false
  d.drop()
  await d.pass(p, 100_000)
  assert.ok(d.asked.length >= 7 && d.asked.length <= 9, String(d.asked.length))
  assert.deepEqual(d.notes(), ['X server: connected', 'X server: connection lost (the server closed it)', 'X server: no connection (ENOENT)'])
})

test('a stop while a connection is being made closes it', async () => {
  const d = new Desk()
  const p = d.watch()
  const turn = p.tick()
  while (d.connects === 0) await Promise.resolve()
  p.stop()
  await turn
  assert.equal(d.open, 0)
  assert.deepEqual(d.notes(), [])
})

test('the pointer is logged only while a locked overlay waits: readable or not, and a long rest once', async () => {
  const d = new Desk()
  const p = d.watch()
  await d.pass(p, 60_000)
  assert.deepEqual(d.notes(), ['X server: connected'])
  p.receive(ZONE)
  await d.pass(p, NOTE_SETTLE_MS + 1_000)
  assert.deepEqual(d.notes(), ['pointer: can be read', 'cursor: drawn'])
  await d.pass(p, POINTER_STILL_MS * 10)
  assert.deepEqual(d.notes(), ['pointer: has not moved for 30 s'], 'an idle player is one line')
  d.pointer = { x: 5, y: 5 }
  await d.pass(p, 1_000)
  assert.deepEqual(d.notes(), ['pointer: moves again'])
  d.pointer = null
  await d.pass(p, 1_000)
  d.pointer = { x: 6, y: 5 }
  await d.pass(p, NOTE_SETTLE_MS * 2)
  assert.deepEqual(d.notes(), [], 'a short failure is no line')
  d.pointer = null
  await d.pass(p, NOTE_SETTLE_MS * 2)
  assert.deepEqual(d.notes(), ['pointer: cannot be read'])
  p.receive('Z|fight')
  await d.pass(p, POINTER_STILL_MS * 2)
  assert.deepEqual(d.notes(), [])
})

test('a player who rests and moves all evening does not fill the log', async () => {
  const d = new Desk()
  const p = d.watch()
  p.receive(ZONE)
  await d.pass(p, 10_000)
  d.notes()
  for (let i = 1; i <= 14; i++) {
    await d.pass(p, POINTER_STILL_MS + 10_000)
    d.pointer = { x: i, y: 0 }
  }
  assert.equal(d.notes().length, NOTE_LIMIT)
})

test('a mouselook turn is no line; a cursor that stays hidden is', async () => {
  const d = new Desk()
  const p = d.watch()
  p.receive(ZONE)
  await d.pass(p, 10_000)
  d.notes()
  const cursor = (): string[] => d.notes().filter((n) => n.startsWith('cursor'))
  for (let i = 0; i < 6; i++) {
    d.drawn = i % 2 === 1
    await d.pass(p, 2_000)
  }
  assert.deepEqual(cursor(), [])
  d.drawn = false
  await d.pass(p, 10_000)
  assert.deepEqual(cursor(), ['cursor: not drawn, so it is over no overlay'])
  d.drawn = null
  await d.pass(p, 10_000)
  assert.deepEqual(cursor(), ['cursor: the X server cannot say, taken as drawn'])
})

test('a look that throws does not reject the turn, is said once by its kind, and leaves the other looks alone', async () => {
  const d = new Desk()
  d.windows = { 1: { wmClass: 'eqgame.exe\0eqgame.exe\0', title: 'EverQuest' } }
  d.active = 1
  d.broken = true
  const p = d.watch()
  p.receive(ZONE)
  assert.equal(side((await d.turns(p, 1)).find((r) => r.t === 'fg')), 'eq')
  await d.pass(p, 5_000)
  assert.deepEqual(d.notes(), ['X server: connected', 'the pointer look failed (RangeError)'])
})

test('a note crosses to main as one bounded line', () => {
  assert.deepEqual(parsePresenceLine(encodeNote('X server: lost (a|b\nR|0)')), { t: 'note', text: 'X server: lost (a|b R|0)' })
  assert.ok(encodeNote('x'.repeat(999)).length < 210)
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

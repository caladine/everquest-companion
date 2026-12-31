// presenceLinuxLog.ts — what the Linux presence watcher writes to the dev log about itself (issue #62).
//
// A locked overlay's unlock button depends on this watcher, and a watcher that could not see the pointer
// said nothing. Each topic below is a STATE: it is said when it changes, never per look, and each has its
// own allowance, so a busy one cannot hide another. Nothing here takes a window title, a path or a place.

/** How long a cursor or pointer reading must last before it is said: a mouselook turn is shorter. */
export const NOTE_SETTLE_MS = 5_000
/** How long the pointer must rest before "it has not moved" is said. */
export const POINTER_STILL_MS = 30_000
/** At most NOTE_LIMIT lines of one topic in this long; the state it ends in is then said late, not lost. */
export const NOTE_WINDOW_MS = 600_000
export const NOTE_LIMIT = 6

interface Topic {
  /** The state now. A null text is a state that needs no line. */
  set: (state: string, text: string | null) => void
  /** Say what waits: a state that has lasted long enough, or one held back by the limit. */
  flush: () => void
}

function topic(say: (text: string) => void, now: () => number, settleMs: number, first: string | null = null): Topic {
  let said = first
  let state = first
  let text: string | null = null
  let since = 0
  let heldBack = 0
  let sent: number[] = []

  function flush(): void {
    if (state === said || now() - since < settleMs) return
    if (text !== null) {
      sent = sent.filter((at) => now() - at < NOTE_WINDOW_MS)
      if (sent.length >= NOTE_LIMIT) return
      sent.push(now())
      say(heldBack === 0 ? text : `${text} (${String(heldBack)} earlier changes not logged)`)
      heldBack = 0
    }
    said = state
  }

  return {
    set(next, nextText) {
      if (next !== state) {
        // A line only the limit kept back is counted; one that did not last is not a change.
        if (state !== said && text !== null && now() - since >= settleMs) heldBack += 1
        state = next
        text = nextText
        since = now()
      }
      flush()
    },
    flush
  }
}

export interface LinuxPresenceLog {
  connected: () => void
  /** There was no connection to make, or the server refused it. */
  refused: (reason: string) => void
  /** A live connection went away. */
  lost: (reason: string) => void
  /** One look at the pointer while a locked overlay waits for it; null when it could not be read. */
  pointer: (at: { x: number; y: number } | null) => void
  /** No locked overlay waits for the pointer: a rest is counted anew. */
  unwatched: () => void
  /** One look at the cursor picture; null when the server cannot say. */
  cursor: (drawn: boolean | null) => void
  /** How one look ended: an error, or null when it went well. */
  look: (name: string, err: unknown) => void
  /** Once per turn of the loop. */
  flush: () => void
}

/** An error by its kind and code only: a message can hold a path. */
function kindOf(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error'
  const { code } = err as { code?: unknown }
  return typeof code === 'string' ? `${err.name} ${code}` : err.name
}

const cursorText = (drawn: boolean | null): string => {
  if (drawn === null) return 'cursor: the X server cannot say, taken as drawn'
  return drawn ? 'cursor: drawn' : 'cursor: not drawn, so it is over no overlay'
}

export function linuxPresenceLog(say: (text: string) => void, now: () => number): LinuxPresenceLog {
  const server = topic(say, now, 0)
  const readable = topic(say, now, NOTE_SETTLE_MS)
  const rest = topic(say, now, 0, 'moves')
  const cursor = topic(say, now, NOTE_SETTLE_MS)
  const looks = new Map<string, Topic>()
  let last: { x: number; y: number; since: number } | null = null

  return {
    connected: () => server.set('connected', 'X server: connected'),
    refused: (reason) => server.set(`refused ${reason}`, `X server: no connection (${reason})`),
    lost: (reason) => server.set(`lost ${reason}`, `X server: connection lost (${reason})`),
    pointer(at) {
      readable.set(String(at !== null), at === null ? 'pointer: cannot be read' : 'pointer: can be read')
      if (at === null) return
      if (last?.x !== at.x || last.y !== at.y) {
        last = { x: at.x, y: at.y, since: now() }
        rest.set('moves', 'pointer: moves again')
      } else if (now() - last.since >= POINTER_STILL_MS) {
        rest.set('still', `pointer: has not moved for ${String(POINTER_STILL_MS / 1000)} s`)
      }
    },
    unwatched() {
      last = null
    },
    cursor: (drawn) => cursor.set(String(drawn), cursorText(drawn)),
    look(name, err) {
      let t = looks.get(name)
      if (t === undefined) looks.set(name, (t = topic(say, now, 0, 'fine')))
      if (err === null) t.set('fine', null)
      else t.set(kindOf(err), `the ${name} look failed (${kindOf(err)})`)
    },
    flush() {
      server.flush()
      rest.flush()
    }
  }
}

// lib/sharedAsk.ts: ONE ANSWER FOR EVERY READER of something main reads on demand. A hook that asks for itself holds a
// copy of its own, so two on one screen can disagree: Best in slot went on counting a buff from an export that was gone,
// because one of its two readers of the spellbook asked again and the other did not (2026-12-27; `useSpellbookDump`).
//
// PURE, so the node test runner loads it.

export interface SharedAsk<T> {
  subscribe: (changed: () => void) => () => void
  /** the last answer; null before the first, and after `clear` */
  snapshot: () => T | null
  /** ask afresh; the asks of one moment (two readers mounting, one push heard by both) are one read */
  ask: () => void
  /** forget the answer: it was another character's */
  clear: () => void
}

/** `read` answers null when its answer is nobody's any more (the character changed under it): it is then dropped. */
export function createSharedAsk<T>(read: () => Promise<T | null>): SharedAsk<T> {
  const readers = new Set<() => void>()
  let value: T | null = null
  let queued = false
  let last = 0
  const set = (next: T | null): void => {
    if (Object.is(next, value)) return
    value = next
    for (const changed of [...readers]) changed()
  }
  const start = (): void => {
    queued = false
    last += 1
    const mine = last
    // Only the last ask's answer counts: an older read can come back later with an older file.
    void read().then((got) => {
      if (mine === last && got !== null) set(got)
    })
  }
  return {
    subscribe: (changed) => {
      readers.add(changed)
      return () => {
        readers.delete(changed)
      }
    },
    snapshot: () => value,
    ask: () => {
      if (queued) return
      queued = true
      queueMicrotask(start)
    },
    clear: () => {
      set(null)
    }
  }
}

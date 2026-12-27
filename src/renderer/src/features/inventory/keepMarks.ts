// inventory/keepMarks.ts — KEEP AND JUNK, the player's own marks on what they hold (the Inventory tab, fork
// #34, 2026-12-16). Notes only: the app never sells, drops or destroys anything. Per character + server in the
// shared per-character store (lib/characterMarks.ts), one `keep:<item>` or `junk:<item>` mark each.
//
// KEEP IS ON THE ITEM, every ` +N` of it (the owner, 2026-12-27: "The keep should be on th item, not thr level of the
// item"): pressed on any copy it is stored under the name without its ` +N`. A keep stored under one ` +N` before that
// keeps the whole item, and comes off with it. JUNK IS ON THE NAME WITH ITS ` +N`: a spare `Cloak of Flames` can be junk
// while the item is kept. Both cover every copy wherever it is, and outlive the copy.

import { itemBaseName } from '../../../../shared/itemStats'
import { useMemo, useSyncExternalStore } from 'react'
import { createMarksStore, marksBlockedText } from '../../lib/characterMarks'

export const KEEP_MARKS_KEY = 'eq.inventory.marks.byCharacter'

export type HeldMark = 'keep' | 'junk'

/** The marks read back: `keep` by item (`keepName`), `junk` by name, ` +N` and all (lowercased). */
export interface HeldMarks {
  keep: ReadonlySet<string>
  junk: ReadonlySet<string>
}

export const NO_MARKS: HeldMarks = { keep: new Set(), junk: new Set() }

const GEM = / \((?:exaltation|ornamentation)\)$/i

/** The name Keep is stored under: no ` +N`; a loose exaltation or ornament keeps the word that sets it apart. */
export function keepName(item: string): string {
  const gem = GEM.exec(item)?.[0] ?? ''
  return `${itemBaseName(item.slice(0, item.length - gem.length))}${gem}`.toLowerCase()
}

export function readHeldMarks(keys: Iterable<string>): HeldMarks {
  const keep = new Set<string>()
  const junk = new Set<string>()
  for (const k of keys) {
    if (k.startsWith('keep:')) keep.add(keepName(k.slice(5)))
    else if (k.startsWith('junk:')) junk.add(k.slice(5))
  }
  return { keep, junk }
}

/** One name's mark: its own Junk, else the item's Keep. */
export function heldMarkOf(marks: HeldMarks, item: string): HeldMark | undefined {
  if (marks.junk.has(item.toLowerCase())) return 'junk'
  return marks.keep.has(keepName(item)) ? 'keep' : undefined
}

/** The marks after pressing `mark` on `item`: pressed again it goes. Keep takes that name's Junk off; Junk leaves the
 *  item's Keep, which its other levels need. */
export function pressHeldMark(keys: readonly string[], item: string, mark: HeldMark): string[] {
  const junk = `junk:${item.toLowerCase()}`
  if (mark === 'junk') return keys.includes(junk) ? keys.filter((k) => k !== junk) : [...keys, junk]
  const name = keepName(item)
  const rest = keys.filter((k) => !k.startsWith('keep:') || keepName(k.slice(5)) !== name)
  // a copy whose own Junk hides the Keep is being kept again, not let go
  if (rest.length < keys.length && !keys.includes(junk)) return rest
  return [...rest.filter((k) => k !== junk), `keep:${name}`]
}

const store = createMarksStore({ key: KEEP_MARKS_KEY, storage: () => localStorage, bridge: () => window.eq })

export interface KeepMarks {
  marks: HeldMarks
  press: (item: string, mark: HeldMark) => void
  /** why the buttons are greyed (no character yet); null when they work */
  blocked: string | null
}

const press = (item: string, mark: HeldMark): void => store.edit((keys) => pressHeldMark(keys, item, mark))

export function useKeepMarks(): KeepMarks {
  const snap = useSyncExternalStore(store.subscribe, store.snapshot)
  return useMemo(() => ({ marks: readHeldMarks(snap.keys), press, blocked: marksBlockedText(snap.status, 'Keep and junk marks') }), [snap])
}

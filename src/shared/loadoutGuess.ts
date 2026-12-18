// shared/loadoutGuess.ts — what the pending card pre-selects for an export, and what it warns about (fork #43; the
// model is shared/loadoutGear.ts). Never a filing: the player's File click is the only one.
//
// THE GEAR GUESS (owner, 2026-12-18: "thats 20 things. i would say more than 3 things differnt is suspect"): a saved
// loadout is pre-selected by its gear only when at most GEAR_DIFF_MAX worn item slots differ from its last export,
// counted over the slots filled in either. With more, the card says how many differ and the guess falls to the `/who`.
//
// THE CLASSES. The export's own `/who` (main, shared/loadoutWho.ts) when the log tail had one; else the class
// detection's classes at the export's time (`guessedClassesAt`, the combo module: every slot resolved, not flagged
// uncertain), labelled as guessed, race unknown (owner: "any way we see the classes and races, is who it?").
//
// THE CLASS CHECK (owner: "Esspecially if the items don't match the classes"): a worn item whose class list (the
// wiki's, `ItemRowFacts.classes`) excludes every class of the loadout is named on the card.

import type { ClassAbbr, ComboInterval } from './classCombo'
import { resolvedClasses } from './classCombo'
import { comboAt, loadoutUncertain } from './comboIndex'
import { classKey, classLabel, gearItemKey, isSocketSlot, type GearSnapshot, type LoadoutGearState, type PendingExport, type WhoStated } from './loadoutGear'

/** More worn item slots than this differing from a loadout's last export, and the gear does not pre-select it. */
export const GEAR_DIFF_MAX = 3

/** How many worn ITEM slots (sockets aside) differ between the export and a snapshot, over the slots filled in either. */
export function gearDiff(exp: GearSnapshot, snap: GearSnapshot): { differ: number; of: number } {
  const keys = (g: GearSnapshot): Map<string, string> => new Map(g.slots.filter((s) => !isSocketSlot(s.slot)).map((s) => [s.slot, gearItemKey(s.name)]))
  const a = keys(exp)
  const b = keys(snap)
  const slots = new Set([...a.keys(), ...b.keys()])
  let differ = 0
  for (const slot of slots) if (a.get(slot) !== b.get(slot)) differ++
  return { differ, of: slots.size }
}

/** The nearest saved loadout by gear, when it is too far to pre-select: the card names how many slots differ. */
export interface GearClosest {
  id: string
  differ: number
}

/** What the pending card pre-selects, and why, in words the card shows. */
export type LoadoutGuess =
  | { kind: 'gear'; id: string; differ: number; of: number }
  | { kind: 'who'; id: string; closest?: GearClosest }
  | { kind: 'new'; name: string; closest?: GearClosest }

const sameRace = (a: string | undefined, b: string | undefined): boolean => a === undefined || b === undefined || a.toLowerCase() === b.toLowerCase()

/** The loadout with the fewest differing slots, and whether another ties it. */
function nearest(state: LoadoutGearState, exp: GearSnapshot): { id: string; differ: number; of: number; tied: boolean } | null {
  let best: { id: string; differ: number; of: number; tied: boolean } | null = null
  for (const l of state.loadouts) {
    if (l.snapshot === null) continue
    const d = gearDiff(exp, l.snapshot)
    if (best === null || d.differ < best.differ) best = { id: l.id, ...d, tied: false }
    else if (d.differ === best.differ) best.tied = true
  }
  return best
}

/**
 * The pre-selected loadout for a pending export: (a) the loadout whose last export differs in at most GEAR_DIFF_MAX
 * worn item slots, when no other is as near; (b) else the one loadout whose classes (and race, when both are known)
 * are the export's `/who`'s (or guessed classes'); (c) else a new loadout named after those classes, or "Loadout <n>".
 */
export function guessLoadout(state: LoadoutGearState, exp: PendingExport): LoadoutGuess {
  const near = nearest(state, exp)
  if (near !== null && !near.tied && near.of > 0 && near.differ <= GEAR_DIFF_MAX) return { kind: 'gear', id: near.id, differ: near.differ, of: near.of }
  const closest = near === null || near.tied ? {} : { closest: { id: near.id, differ: near.differ } }
  const who = exp.who
  if (who !== undefined) {
    const same = state.loadouts.filter((l) => l.classes.length > 0 && classKey(l.classes) === classKey(who.classes) && sameRace(l.race, who.race))
    if (same.length === 1) return { kind: 'who', id: same[0].id, ...closest }
  }
  const base = who === undefined ? `Loadout ${String(state.loadouts.length + 1)}` : classLabel(who.classes)
  let name = base
  for (let n = 2; state.loadouts.some((l) => l.name.toLowerCase() === name.toLowerCase()); n++) name = `${base} (${String(n)})`
  return { kind: 'new', name, ...closest }
}

/** The class detection's classes at `ts`: the combo interval covering it, every slot resolved, not flagged uncertain. */
export function guessedClassesAt(intervals: readonly ComboInterval[], ts: number): ClassAbbr[] | null {
  const interval = comboAt(intervals, ts)
  if (interval === null || interval.slots.length === 0 || loadoutUncertain(interval)) return null
  return interval.slots.every((s) => s.candidates.length === 1) ? resolvedClasses(interval) : null
}

/** The export with classes to judge by: its own `/who`, else the guessed classes (marked `guessed`, no race). */
export function withClasses(exp: PendingExport, intervals: readonly ComboInterval[]): PendingExport {
  if (exp.who !== undefined) return exp
  const classes = guessedClassesAt(intervals, exp.at)
  const who: WhoStated | undefined = classes === null ? undefined : { at: exp.at, classes, guessed: true }
  return who === undefined ? exp : { ...exp, who }
}

/**
 * The worn items (sockets aside) none of `classes` can wear, by the item's own class list; an item whose list is
 * unknown, `ALL`, or not a clean list of class codes is never named.
 */
export function unwearable(exp: GearSnapshot, classes: readonly string[], classesOf: (name: string) => readonly string[] | undefined): string[] {
  if (classes.length === 0) return []
  const out: string[] = []
  for (const s of exp.slots) {
    if (isSocketSlot(s.slot)) continue
    const can = classesOf(s.name)
    if (can !== undefined && can.length > 0 && !classes.some((c) => can.includes(c)) && !out.includes(s.name)) out.push(s.name)
  }
  return out
}

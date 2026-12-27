// dropObs/killRows.ts — the player's own kills, one row each, for the wiki's `kill` events
// (docs/community/requirements/drop-db-submit.md, 2026-11-29). Pure: the two snapshots are handed in.
//
// WHERE THEY COME FROM: the `progression` module's credited-kill columns (`killTs`, `killZone` into
// `zoneName`, `killName` into `killNames`; engine/crates/fold/src/modules/progression.rs), the same
// full read the Leveling tab gets, archived history merged when Keep log history is on
// (shared/logArchive/mergeProgression.ts). No engine change: the columns are already served.
//
// WHICH KILLS: only the ones the log credits to the player, `You have slain X!` and `X has been slain
// by <your bound pet>!`. A kill someone else made (`X has been slain by Y!`) is kept by the engine as
// a bare timestamp with no name (`witnessTs`), so it cannot be sent.
//
// LEFT OUT: a kill with no name (an archive folded before `killName` existed, -1), a kill before the
// log's first zone line (-1), and any name the `kills` module did not count as a kill: that module
// refuses a player slain by a mob and the player's own pets (`is_friendly_death`), so its mob list is
// the engine's own word on "this was a mob". When that list cannot be read, no kill is sent.
// The player names (own characters, the group) are refused later, with loot's (events.ts).

import type { KillRowIn } from './events'

/** The columns of a progression snapshot this reads (shared/progressionTypes.ts). */
export interface KillColumns {
  killTs?: readonly number[]
  /** The engine's own stamps, when `killTs` was read over in another zone (logZone.ts). */
  killReadTs?: readonly number[]
  killZone?: readonly number[]
  killName?: readonly number[]
  killNames?: readonly string[]
  zoneName?: readonly string[]
}

/** `kills` module's `state.mobs` keys: the engine's identity key, the name trimmed and lowercased. */
export const killKey = (name: string): string => name.trim().toLowerCase()

/** The `kills` module snapshot's mob keys, or null when the snapshot is not one. */
export function killedMobKeys(state: unknown): Set<string> | null {
  const mobs = (state as { mobs?: unknown } | null)?.mobs
  if (mobs === null || typeof mobs !== 'object' || Array.isArray(mobs)) return null
  return new Set(Object.keys(mobs).map(killKey))
}

type Columns = Required<Omit<KillColumns, 'killReadTs'>> & Pick<KillColumns, 'killReadTs'>

const isNums = (v: unknown): v is readonly number[] => Array.isArray(v)
const isStrs = (v: unknown): v is readonly string[] => Array.isArray(v)

/** Kill `i` of the columns as a row, or null when it names no mob or no zone, or the kills module
 *  did not count it. */
function rowAt(p: Columns, i: number, counted: ReadonlySet<string>): KillRowIn | null {
  const npc = p.killNames[p.killName[i] ?? -1]
  const zone = p.zoneName[p.killZone[i] ?? -1]
  if (typeof npc !== 'string' || typeof zone !== 'string' || npc === '' || zone === '') return null
  if (!counted.has(killKey(npc))) return null
  return { ts: p.killTs[i], ...(p.killReadTs === undefined ? {} : { readTs: p.killReadTs[i] }), npc, zone }
}

/** The columns, when every one this reads is there. */
function columnsOf(progression: unknown): Columns | null {
  if (progression === null || typeof progression !== 'object') return null
  const p = progression as KillColumns
  return isNums(p.killTs) && isNums(p.killZone) && isNums(p.killName) && isStrs(p.killNames) && isStrs(p.zoneName) ? (p as Columns) : null
}

/** One row per credited kill that names its mob and its zone, and that the kills module counted. */
export function killRows(progression: unknown, counted: ReadonlySet<string> | null): KillRowIn[] {
  const p = columnsOf(progression)
  if (p === null || counted === null) return []
  const out: KillRowIn[] = []
  for (let i = 0; i < p.killTs.length; i++) {
    const row = rowAt(p, i, counted)
    if (row !== null) out.push(row)
  }
  return out
}

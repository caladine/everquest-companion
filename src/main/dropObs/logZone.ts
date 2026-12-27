// dropObs/logZone.ts — the log's stamps read in the time zone the booked report IDs were built under.
//
// A log stamp is a wall clock with no zone. The engine reads it through the PC's zone at the attach
// (engine/crates/eqlog/src/timestamp.rs), so the same line gets another `ts` after the PC's zone
// changes, and every report ID hashes `ts` (events.ts). Until 2026-12-26 that gave the whole history
// new IDs and would have sent it all again. Now the state keeps the zone its IDs were built under
// (state.ts `stampZone`); while the engine reads in another one, each row's stamp is taken back to
// its wall clock and read in the kept zone, before an event is built. That reading is for the ID
// alone: the engine's own stays beside it (`readTs`) for the time the report carries and the check
// against now. After a move east the kept zone puts what just dropped hours into the future.
//
// ARCHIVED ROWS KEEP THE ZONE THEY WERE CAPTURED IN (`Segment.stampZone`), so one snapshot can hold
// stamps of several zones; `archived` says how many leading rows are of which. A segment from before
// the field existed is taken as read in the kept zone: its rows were sent under those very stamps. A
// segment that could not say its zone ('') is left out.
//
// DAYLIGHT SAVING. Both directions follow the engine's rule (ECMA-262): a repeated hour is its first
// pass, a skipped hour is read at the offset before the change. So the hour after a spring change in
// the engine's zone can stand for two wall clocks (02:30, which that zone skipped, and 03:30). When
// the two are different moments in the kept zone, the row is left out: never sent wrong, never sent
// twice, and sent once the PC reads in the kept zone again. A row left out has the stamp 0, which
// events.ts never sends.
//
// Pure: no Electron. Throws a RangeError for a zone this computer does not know (service.ts holds).

import type { ArchivedRows } from '../../shared/logArchive/segment'
import type { ObsState } from './state'

const DAY_MS = 24 * 60 * 60_000
/** Every modern change of offset falls on a quarter hour, so one lookup answers for a quarter. */
const QUARTER_MS = 15 * 60_000

const FIXED = /^([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/

type OffsetAt = (ms: number) => number

const held = new Map<string, OffsetAt>()

/** A zone's distance east of UTC at an instant, in ms: an IANA name, or the engine's `+HH:MM`. */
function offsetIn(zone: string): OffsetAt {
  const known = held.get(zone)
  if (known !== undefined) return known
  const fixed = FIXED.exec(zone)
  const made = fixed === null ? namedOffset(zone) : fixedOffset(fixed)
  held.set(zone, made)
  return made
}

function fixedOffset(m: RegExpExecArray): OffsetAt {
  const ms = (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] ?? 0)) * 1000
  const signed = m[1] === '-' ? -ms : ms
  return () => signed
}

function namedOffset(zone: string): OffsetAt {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric'
  })
  const quarters = new Map<number, number>()
  return (ms) => {
    const quarter = Math.floor(ms / QUARTER_MS)
    const had = quarters.get(quarter)
    if (had !== undefined) return had
    const at = quarter * QUARTER_MS
    const p = Object.fromEntries(format.formatToParts(at).map((x) => [x.type, Number(x.value)]))
    const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at
    quarters.set(quarter, offset)
    return offset
  }
}

/** The instant a wall clock (ms, written as if it were UTC) names in a zone, by the engine's rule. */
function instantOf(offset: OffsetAt, wall: number): number {
  const before = wall - offset(wall - DAY_MS)
  const after = wall - offset(wall + DAY_MS)
  const real = [before, after].filter((ms) => ms + offset(ms) === wall)
  return real.length > 0 ? Math.min(...real) : before
}

/** `ts`, read by the engine in `from`, as it would read in `to`; null when the wall clock is not certain. */
export function rereadStamp(ts: number, from: string, to: string): number | null {
  if (from === to) return ts
  const [was, now] = [offsetIn(from), offsetIn(to)]
  const out = instantOf(now, ts + was(ts))
  // The other wall clock that reads as `ts`: one the spring change in `from` skipped.
  const skipped = ts + was(ts - DAY_MS)
  if (instantOf(was, skipped) === ts && instantOf(now, skipped) !== out) return null
  return out
}

/** The stamps of a served column as the kept zone reads them, 0 for one left out; null when every
 *  one is already the kept zone's. `live`: the zone the engine reads the log in. */
export function stampsInZone(stamps: readonly number[], archived: readonly ArchivedRows[], live: string, kept: string): number[] | null {
  const zones = archived.flatMap((a) => Array.from({ length: a.rows }, () => a.stampZone ?? kept))
  if (live === kept && zones.every((z) => z === kept)) return null
  return stamps.map((ts, i) => {
    const zone = zones[i] ?? live
    return zone === '' || !(ts > 0) ? 0 : (rereadStamp(ts, zone, kept) ?? 0)
  })
}

/** The loot module's rows with their stamps in the kept zone (`stampsInZone`), the engine's own in `readTs`. */
export function lootInZone(rows: readonly unknown[], archived: readonly ArchivedRows[], live: string, kept: string): readonly unknown[] {
  const tsOf = (r: unknown): number => {
    const ts = (r as { ts?: unknown } | null)?.ts
    return typeof ts === 'number' ? ts : 0
  }
  const stamps = stampsInZone(rows.map(tsOf), archived, live, kept)
  return stamps === null ? rows : rows.map((r, i) => (tsOf(r) === stamps[i] ? r : { ...(r as object), ts: stamps[i], readTs: tsOf(r) }))
}

/** The progression module's state with its kill stamps in the kept zone, the engine's own in `killReadTs`. */
export function killsInZone(state: unknown, archived: readonly ArchivedRows[], live: string, kept: string): unknown {
  const killTs = (state as { killTs?: unknown } | null)?.killTs
  if (!Array.isArray(killTs)) return state
  const stamps = stampsInZone(killTs as number[], archived, live, kept)
  return stamps === null ? state : { ...(state as object), killTs: stamps, killReadTs: killTs }
}

/** Some report was delivered, refused or is on its way: its ID must stay what it is. */
export const hasBooked = (s: ObsState): boolean => s.delivered.length > 0 || Object.keys(s.kept).length > 0 || s.inFlight !== null

/** The zone the booked IDs were built under: the one saved, or `live` (saved from here on) while
 *  nothing is booked or the state is from before it was saved. */
export function keptZone(s: ObsState, live: string): string {
  if (s.stampZone === '' || !hasBooked(s)) s.stampZone = live
  return s.stampZone
}

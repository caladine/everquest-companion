// shared/levelClimb.ts — where a climb to the level cap ends, one rule for its readers: the
// Reincarnations panel's rows (reincarnationClimbs.ts) and the XP overlay's `Run` (runSlice.ts).
//
// It ends at the first ding at the cap OF THAT DING'S DAY (50, then 55 from Rulers of Kunark:
// `statCaps.levelCapOn`), so a climb finished at 50 in November stays finished after the cap moved.
//
// Pure, relative imports.

import type { LevelEvent } from './types'
import { levelCapOn } from './planner/statCaps'

/** The dings after `ts` and before `until`, cut at the first one at its day's cap, which they include. */
export function climbDings(levels: readonly LevelEvent[], ts: number, until: number): LevelEvent[] {
  const out: LevelEvent[] = []
  for (const d of levels) {
    if (d.ts <= ts || d.ts >= until) continue
    out.push(d)
    if (d.level >= levelCapOn(d.ts)) break
  }
  return out
}

/** The ding that finished the climb, or null while it has not reached the cap. */
export function capDing(dings: readonly LevelEvent[]): LevelEvent | null {
  const last = dings.at(-1)
  return last !== undefined && last.level >= levelCapOn(last.ts) ? last : null
}

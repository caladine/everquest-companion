// shared/runSlice.ts — THE XP OVERLAY'S `Run` FILTER (rookie6256, fork issue #58;
// requirements/xp-overlay.md): the current reincarnation run, across every zone, to the level cap.
//
// WHICH RUN IT IS IS NOT DECIDED HERE. It is the run the Leveling tab's Guide tracks, started by
// hand or detected (guideJourney.ts, read through the one hook both windows use,
// features/leveling/guide/useGuideRun.ts). This file adds only where it ends: the first ding at the
// cap, by the Reincarnations panel's own rule (levelClimb.ts). The numbers are the slice's
// (`timeslice.ts` 'run'), from the start to that ding, or to the live edge while it climbs.
//
// Pure, relative imports; tests/runSlice.test.mts.

import type { GuideJourney } from './guideJourney'
import { capDing, climbDings } from './levelClimb'
import { levelCapOn } from './planner/statCaps'
import type { LevelEvent } from './types'

export interface RunRead {
  /** the run's classes, as the Guide keys them (`ENC/MNK/PAL`) */
  trioKey: string
  startTs: number
  /** the level it started at, when the log had stated one */
  startLevel: number | null
  /** the first ding at the cap, or null while it climbs */
  reachedTs: number | null
  /** the cap it climbs to, or reached; null for a run started at the cap, which has no climb */
  target: number | null
  /** its dings after the start, up to the cap */
  dings: LevelEvent[]
}

export type RunStart = Pick<GuideJourney, 'trioKey' | 'startTs' | 'startLevel'>

/** The Guide's run with its end; null when the Guide has no start for it. `capNow`: the cap on the
 *  day of the log's newest line, what a run still climbing climbs to. */
export function runRead(run: RunStart, levels: readonly LevelEvent[], capNow: number): RunRead | null {
  const { trioKey, startTs, startLevel } = run
  if (startTs === null) return null
  const dated = [...levels].sort((a, b) => a.ts - b.ts)
  const dings = climbDings(dated, startTs, Infinity)
  const reached = capDing(dings)
  const cap = reached === null ? capNow : levelCapOn(reached.ts)
  const climbs = reached !== null || startLevel === null || startLevel < cap
  return { trioKey, startTs, startLevel, reachedTs: reached?.ts ?? null, target: climbs ? cap : null, dings }
}

/** Has it reached the cap? False with no run. */
export function runFinished(run: RunRead | null | undefined): boolean {
  return typeof run?.reachedTs === 'number'
}

/** The header's title on the Run filter: `Run`, `Run · done` at the cap, `Run · none`. */
export function runTitle(run: RunRead | null): string {
  if (run === null) return 'Run · none'
  return runFinished(run) ? 'Run · done' : 'Run'
}

/** `level 2 to 34`: where the run started and the level it last dinged. '' when no start level is known. */
export function runLevels(run: RunRead): string {
  if (run.startLevel === null) return ''
  const now = run.dings.at(-1)?.level ?? run.startLevel
  return now === run.startLevel ? `level ${String(now)}` : `level ${String(run.startLevel)} to ${String(now)}`
}

/** How the Run filter is worded inside a sentence (the span line, the picker). */
export function runCaption(run: RunRead | null): string {
  if (run === null) return 'no run'
  const levels = runLevels(run)
  return levels === '' ? `${run.trioKey} run` : `${run.trioKey} run, ${levels}`
}

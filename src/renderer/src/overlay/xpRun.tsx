// xpRun.tsx — the XP overlay's `Run` filter, its window half (rookie6256, fork issue #58;
// requirements/xp-overlay.md). Which run it is comes from `useGuideRun`, the Leveling tab's Guide's own
// reader over the same stored settings, so a run started or restarted there moves this window at once.
// Where it ends is shared/runSlice.ts; the range is timeslice.ts 'run'.
//
// The engine's `combo` and `leveling` modules are read only while the filter is picked, and the run
// handed on is the same object until the run itself changes: `combo` moves with every class cast, and
// a new object each time would re-run the whole `rangeStats` fold.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { type JSX, useMemo } from 'react'
import type { CharacterSnap, LevelingSnap, OverlayConfig } from '@shared/types'
import type { ComboSnap } from '@shared/classCombo'
import { levelCapOn } from '@shared/planner/statCaps'
import { runRead, type RunRead } from '@shared/runSlice'
import { useGuidePrefs } from '../features/leveling/guide/useGuidePrefs'
import { useGuideRun } from '../features/leveling/guide/useGuideRun'
import { EMPTY_LEVELING } from '../features/leveling/levelingModule'
import { EMPTY_COMBO } from '../features/profiles/ClassComboData'
import { useOverlayModule } from './useOverlayModule'
import { pickedXpSlice } from './xpInstance'

/** Why there is no run to measure: the log is not read yet, the classes are unknown, or no start. */
type NoRun = 'reading' | 'classes' | 'start'

export interface XpRun {
  run: RunRead | null
  /** Picked with no run: why. Null otherwise. */
  none: NoRun | null
}

const NO_RUN_TEXT: Record<NoRun, string> = {
  reading: 'Reading log…',
  classes: 'Your classes are not known yet. Type /who in game.',
  start: 'No run found yet. Press Start run in Leveling > Guide.'
}

/** The Guide's current run and where it ends. `lastTs`: the log's newest line. */
export function useXpRun(character: CharacterSnap['character'], lastTs: number, config: OverlayConfig | null): XpRun {
  const on = pickedXpSlice(config) === 'run'
  const combo = useOverlayModule<ComboSnap>('combo', EMPTY_COMBO, on)
  const leveling = useOverlayModule<LevelingSnap>('leveling', EMPTY_LEVELING, on)
  const [prefs] = useGuidePrefs()
  const { levels, aaSpends: spends } = leveling
  const { run: found } = useGuideRun({ character: on ? character : null, combo, levels, spends, runStarts: prefs.runStarts })
  const { trioKey = '', startTs = null, startLevel = null } = found ?? {}
  // The cap moves on one day, not with every line, so it is the memo's key and not `lastTs`.
  const capNow = levelCapOn(lastTs)
  const run = useMemo(
    () => runRead({ trioKey, startTs, startLevel }, levels, capNow),
    [trioKey, startTs, startLevel, levels, capNow]
  )
  if (!on || run !== null) return { run, none: null }
  if (character === null || !combo.ready || leveling === EMPTY_LEVELING) return { run, none: 'reading' }
  return { run, none: found === null ? 'classes' : 'start' }
}

/** In place of the rows while there is no run: a sentence, not four dashes. */
export function NoRunLine({ why }: { why: NoRun }): JSX.Element {
  return (
    <div data-testid="xp-no-run" data-why={why} style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.5)', padding: '8px 2px' }}>
      {NO_RUN_TEXT[why]}
    </div>
  )
}

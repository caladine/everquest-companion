// leveling/guide/useGuideRun.ts — THE CURRENT RUN, one reader for the two windows that show it: the
// Guide (useGuideJourney.ts) and the XP overlay's `Run` filter (overlay/xpRun.tsx, fork issue #58).
// Each window reads its modules through its own bridge and hands them in; which run that makes, and
// which hand start applies, is answered here, so the two can never disagree. A run found by itself
// starts at its reincarnation, as in the Reincarnations panel (`runReincarnation`).
//
// MUI-free: the overlay bundle imports it.

import { useMemo } from 'react'
import type { ComboSnap } from '@shared/classCombo'
import { guideJourney, journeyKey, manualRunStart, runReincarnation, runStartKeys, type GuideJourney } from '@shared/guideJourney'
import type { GuidePrefs } from '@shared/levelingGuide'
import type { AASpendEvent, CharacterSnap, LevelEvent } from '@shared/types'
import { primaryName } from '@shared/characterAliases'
import { useAliasAware } from '../../../lib/activeAliases'

export interface GuideRunInput {
  /** whose log this is; null reads no run */
  character: CharacterSnap['character'] | undefined
  combo: ComboSnap
  levels: readonly LevelEvent[]
  /** `LevelingSnap.aaSpends`: the reincarnation lines are among them */
  spends: readonly AASpendEvent[]
  runStarts: GuidePrefs['runStarts']
}

export interface GuideRun {
  /** the run's key, '' while the character or the trio is not known */
  identity: string
  run: GuideJourney | null
}

export function useGuideRun({ character: named, combo, levels, spends, runStarts }: GuideRunInput): GuideRun {
  // An alias's run is its character's: kept under the primary's name (lib/activeAliases.ts).
  const character = useAliasAware(named)
  // the clock is read when the run's inputs change, not per render: a run only moves on new log lines
  const reincarnation = useMemo(() => runReincarnation({ combo, levels, spends, now: Date.now() }), [combo, levels, spends])
  const keys = character ? runStartKeys(combo, reincarnation).map((classes) => journeyKey(primaryName(character), character.server, classes)) : []
  const identity = keys[0] ?? ''
  const manual = manualRunStart(runStarts, keys)
  const run = useMemo(
    () => (identity === '' ? null : guideJourney({ combo, levels, reincarnation, manualStart: manual, now: Date.now() })),
    [identity, combo, levels, reincarnation, manual]
  )
  return { identity, run }
}

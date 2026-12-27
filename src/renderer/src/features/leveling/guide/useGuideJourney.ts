// leveling/guide/useGuideJourney.ts — "Current trio & journey" (PR #25, alathon): the current
// trio's run, found from its reincarnation (else its recorded level-ups) or started by hand. Its
// switches live in the Guide's own settings (`GuidePrefs.journey`, `timeMode`, `runStarts`: sanitized,
// one key), and a hand start is kept per character, server and exact trio (`journeyKey`), never as a
// global date. With no reincarnation in the log, below level 10 the run is on the character's two
// classes; once the tertiary arrives the trio's run continues it, and a hand start made under the
// pair's key still applies (`runStartKeys`). Which run it is comes from `useGuideRun`, which the XP
// overlay's `Run` filter reads too.

import type { CharacterSnap, LevelingSnap } from '@shared/types'
import type { GuideJourney } from '@shared/guideJourney'
import type { GuidePrefs, JourneyTime } from '@shared/levelingGuide'
import { useModule } from '../../../lib/useModule'
import { useComboSnap } from '../../profiles/ClassComboData'
import { EMPTY_LEVELING } from '../levelingModule'
import { useGuideRun } from './useGuideRun'

export interface GuideJourneyState {
  /** the run's key, '' while the character or the trio is not known */
  identity: string
  timeMode: JourneyTime
  setTimeMode: (mode: JourneyTime) => void
  enabled: boolean
  setEnabled: (enabled: boolean) => void
  run: GuideJourney | null
  start: () => void
}

export function useGuideJourney(prefs: GuidePrefs, set: (patch: Partial<GuidePrefs>) => void): GuideJourneyState {
  const character = useModule<CharacterSnap>('character')?.character
  const combo = useComboSnap()
  const { levels, aaSpends: spends } = useModule<LevelingSnap>('leveling') ?? EMPTY_LEVELING
  const { identity, run } = useGuideRun({ character, combo, levels, spends, runStarts: prefs.runStarts })
  return {
    identity,
    timeMode: prefs.timeMode,
    setTimeMode: (timeMode) => {
      set({ timeMode })
    },
    enabled: prefs.journey,
    setEnabled: (journey) => {
      set({ journey })
    },
    run,
    start: () => {
      if (identity === '') return
      set({ journey: true, runStarts: { ...prefs.runStarts, [identity]: Date.now() } })
    }
  }
}

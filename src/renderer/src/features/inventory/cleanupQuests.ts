// inventory/cleanupQuests.ts — THE QUESTS AS THE CLEANUP JUDGE READS THEM (fork #59): the Quests tab's data and progress,
// and the Plane of Sky turn-ins the app keeps. A quest is done when the Quests tab says every step of it is.

import { useMemo } from 'react'
import { questFacts } from '@shared/cleanup/questFacts'
import type { CleanupQuest } from '@shared/cleanup/types'
import { mobKey } from '@shared/mobKey'
import { questCountKey } from '@shared/quests/questEvidence'
import { buildQuestGraph } from '@shared/quests/questGraph'
import { questDone } from '@shared/quests/questGraphView'
import type { QuestEvidence, QuestProgressState } from '@shared/quests/types'
import type { TurnInSnap } from '@shared/types'
import { getPoskyData } from '../../data'
import { useModule } from '../../lib/useModule'
import { useOwnedProgress } from '../posky/ownedProgress'
import { turnInLedgerOf } from '../posky/progressFolds'
import { useQuestData, type QuestTabData } from '../quests/questData'
import { useQuestTabProgress } from '../quests/questProgressSeam'

/**
 * Whether every step of a page is done, worked out only for a page the player ticked something on or handed something in
 * for: the rest cannot be done, and a graph for each of the hundreds a full bag names would hold the window up.
 */
function doneReader(data: QuestTabData, progress: QuestProgressState, evidence: QuestEvidence): (page: string) => boolean {
  const ticked = new Set(Object.entries(progress.ticks).flatMap(([k, v]) => (v ? [k.slice(0, k.indexOf('|'))] : [])))
  const npcs = new Set(evidence.handIns.map((h) => mobKey(h.npc)))
  const known = new Map<string, boolean>()
  return (page) => {
    const had = known.get(page)
    if (had !== undefined) return had
    const q = data.byPage.get(page)
    const touched = ticked.has(page) || data.details[page]?.steps?.some((s) => s.npc !== undefined && npcs.has(mobKey(s.npc))) === true
    const done =
      q !== undefined &&
      touched &&
      questDone(buildQuestGraph({ quests: [q], catalog: (p) => data.byPage.get(p), details: data.details, items: data.items, npcs: data.npcs, progress, evidence, options: { countKey: questCountKey } }), page)
    known.set(page, done)
    return done
  }
}

/** A quest by its name or page; null while the quest data loads. */
export function useCleanupQuests(): ((name: string) => CleanupQuest | undefined) | null {
  const data = useQuestData()
  const { progress, evidence, loading } = useQuestTabProgress(data)
  const turnIns = useModule<TurnInSnap>('turnins')
  const [held] = useOwnedProgress()
  return useMemo(() => {
    if (loading) return null
    const handed = turnInLedgerOf(held, turnIns).turnIns
    return questFacts({ quests: data.quests, details: data.details, sky: getPoskyData().quests, done: doneReader(data, progress, evidence), skyDone: (key) => (handed.all[key] ?? 0) > 0 })
  }, [data, progress, evidence, loading, turnIns, held])
}

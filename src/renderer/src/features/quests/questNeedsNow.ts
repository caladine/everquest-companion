// quests/questNeedsNow.ts — what the Quests tab plan and the epic keep list still need RIGHT NOW, for a few
// items. Moved out of QuestItemWatcher.tsx (the quest item warning) when the con card's "needed from this
// mob" line (2026-12-22, ConNeedsWatcher.tsx) came to ask the same question of a mob's drops: one answer,
// two askers. Nothing is built unless one of the items is one the plan or the epic list can need at all.

import { useEffect, useRef, type RefObject } from 'react'
import type { LootSnap, TurnInSnap } from '@shared/types'
import { questCountKey } from '@shared/quests/questEvidence'
import { type EpicKeepIndex } from '@shared/quests/questEpicKeep'
import { questItemAliases, questPlanItemNeeds, questPlanSellNeeds, type QuestItemNeed } from '@shared/quests/questLootWarn'
import { useModule } from '../../lib/useModule'
import { factionRowsNow } from '../factions/useFactionRows'
import { useHeldProgress } from '../posky/progressStore'
import { useOwnedProgress } from '../posky/ownedProgress'
import { useCountSource } from '../posky/useCountSource'
import { type QuestTabData } from './questData'
import { epicIndexOf } from './questEpicKeepData'
import { questEvidenceOf } from './questEvidenceStore'
import { planItemKeys, planRouteGraph } from './questGraphHooks'
import { questTabEvidenceOf, questTabProgressOf } from './questProgressSeam'
import { useQuestProgress } from './useQuestProgress'
import { useQuestSales } from './useQuestSales'
import { useQuestViewPrefs } from './questViewPrefs'

const NO_LOOT: LootSnap = []
const NO_NEEDS: ReadonlyMap<string, QuestItemNeed> = new Map()
const NO_KEYS: ReadonlySet<string> = new Set()

/** What the moments are judged against: the plan's needs, the epic list, and what is held. */
export interface Needs {
  plan: ReadonlyMap<string, QuestItemNeed>
  /** the plan's needs and the ways not shown: what a merchant's offer, a sale or a destroy is judged by */
  sell: ReadonlyMap<string, QuestItemNeed>
  epic: EpicKeepIndex
  held: Readonly<Record<string, number>>
  aliases: ReadonlyMap<string, readonly string[]>
  /** the count source reads the export and tracks forward from it: a looted count is the log's until the next export */
  sinceExport: boolean
}

/** What the plan's needs are built from, as the last render held it. */
export interface NeedsInputs {
  stored: ReturnType<typeof useQuestProgress>['state']
  loot: LootSnap | null
  progress: ReturnType<typeof useHeldProgress>[0]
  countSource: ReturnType<typeof useCountSource>
  turnIns: TurnInSnap | null
  sales: ReturnType<typeof useQuestSales>
  epicKeep: ReturnType<typeof useQuestViewPrefs>['epicKeep']
}

/** This render's inputs, and the same kept in a ref for a callback: window-wide snapshots, so holding them costs nothing. */
export function useNeedsInputs(): { now: NeedsInputs; latest: RefObject<NeedsInputs> } {
  const loot = useModule<LootSnap>('loot')
  const sales = useQuestSales()
  const stored = useQuestProgress().state
  const [progress] = useOwnedProgress()
  const countSource = useCountSource()
  const turnIns = useModule<TurnInSnap>('turnins')
  const epicKeep = useQuestViewPrefs().epicKeep
  const latest = useRef<NeedsInputs>({ stored, loot, progress, countSource, turnIns, sales, epicKeep })
  // Declared before the callers' readers: an effect run sees the inputs of its own render.
  useEffect(() => {
    latest.current = { stored, loot, progress, countSource, turnIns, sales, epicKeep }
  })
  return { now: { stored, loot, progress, countSource, turnIns, sales, epicKeep }, latest }
}

/**
 * What the plan still needs and what the epic list keeps right now, built only for these items; null when
 * none can matter. The plan's graph is built only when an item is one it can need.
 */
/** The plan's reach: every item key any step of the plan could need (its ways not shown too), and the epic keep list. */
function planScope(data: QuestTabData, stored: NonNullable<NeedsInputs['stored']>, epicKeep: NeedsInputs['epicKeep']) {
  const progress = questTabProgressOf(stored, { loading: false, details: data.details })
  const planKeys = progress.plan.length > 0 ? planItemKeys(data, progress) : NO_KEYS
  const aliases = questItemAliases(data.items, questCountKey)
  const epic = epicIndexOf(data, epicKeep, progress.plan)
  const inPlan = (k: string): boolean => planKeys.has(k) || (aliases.get(k) ?? []).some((a) => planKeys.has(a))
  return { progress, aliases, epic, inPlan }
}

/**
 * Whether the Quests tab plan or the epic keep list reads an item AT ALL, whatever is held (a step done or a count
 * met still reads it): what a keep or destroy is judged by (the Inventory tab's "No plan needs it", queue item 8).
 * Null until the stored progress has loaded. The same reach `needsFor` checks before it builds anything.
 */
export function planReads(data: QuestTabData, x: Pick<NeedsInputs, 'stored' | 'epicKeep'>): ((item: string) => boolean) | null {
  if (x.stored === null) return null
  const { epic, inPlan } = planScope(data, x.stored, x.epicKeep)
  return (item) => {
    const k = questCountKey(item)
    return inPlan(k) || epic.has(k)
  }
}

export function needsFor(items: readonly string[], data: QuestTabData, x: NeedsInputs): Needs | null {
  if (x.stored === null) return null
  const { progress, aliases, epic, inPlan } = planScope(data, x.stored, x.epicKeep)
  const keys = items.map((item) => questCountKey(item))
  if (!keys.some((k) => inPlan(k) || epic.has(k))) return null
  // folded as the tab's own (questProgressSeam.ts): the plan graph's slot is shared, and the game's spellings count
  const raw = questEvidenceOf({ loot: x.loot ?? NO_LOOT, progress: x.progress, countSource: x.countSource, turnIns: x.turnIns, sales: x.sales, factionRows: factionRowsNow() })
  const evidence = questTabEvidenceOf(raw, data.items)
  const rg = keys.some(inPlan) ? planRouteGraph(data, progress, evidence) : null
  const plan = rg === null ? NO_NEEDS : questPlanItemNeeds(rg.graph, rg.plan ?? [], data.items, questCountKey)
  const sell = rg === null ? NO_NEEDS : questPlanSellNeeds(rg.graph, rg.plan ?? [], data.items, questCountKey)
  return { plan, sell, epic, held: evidence.held, aliases, sinceExport: x.countSource === 'inventory' }
}

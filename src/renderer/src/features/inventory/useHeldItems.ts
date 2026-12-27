// inventory/useHeldItems.ts — the Inventory tab's list, live: the newest export's rows through the owned seam
// (the sheet's carry rows plus the collection book's pieces, as the Pet Den reads them; shared/owned.ts), what
// main says each is for (`items:rowFacts`, asked once per name and kept for the window), the epic list, the
// player's own marks, and what is known of its price (shared/itemPrice.ts: the most merchants paid or offered and
// his own Auction House sales from the log, the wiki's merchant value, his typed price from the Auction House watchlist).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { collectionCarryRows } from '@shared/owned'
import type { CarryRow } from '@shared/carryAll'
import type { ItemRowFacts } from '@shared/itemUse'
import { logPrices } from '@shared/itemPrice'
import { useBazaarWatch } from '../bazaar/useBazaarWatch'
import { useAuctionHouseSnap } from '../bazaar/useParcelReads'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useGearOwnership } from '../gear/useGearOwnership'
import { useEpicOwners } from '../quests/questEpicKeepData'
import { questDataNow } from '../quests/questData'
import { planReads, useNeedsInputs } from '../quests/questNeedsNow'
import { useWishlist } from '../wishlist/useWishlist'
import { wishKeysOf } from '@shared/planner/wishlist'
import { sourceItemKey } from '@shared/itemSources'
import { heldItems, heldTotals, judge, namesToAsk, noPlanNeeds, pageName, priced, withLoadouts, type HeldItem, type JudgedItem, type PlanReads } from './heldItems'
import { useKeepMarks, type KeepMarks } from './keepMarks'
import { useLoadoutGear, type LoadoutGearView } from './useLoadoutGear'

const NO_ROWS: readonly CarryRow[] = []

/** name -> facts, for the window's life: committed data, the same for every character. */
const FACTS = new Map<string, ItemRowFacts>()

/** Names per ask, so a first visit with a thousand names never holds main up in one piece. */
const ASK_SIZE = 250

async function askInTurn(names: readonly string[]): Promise<void> {
  for (let i = 0; i < names.length; i += ASK_SIZE) {
    const got = await window.eq.itemRowFacts(names.slice(i, i + ASK_SIZE))
    for (const [name, facts] of Object.entries(got)) FACTS.set(name, facts)
  }
}

/** What is being asked now, so two readers of one list ask for it once. */
const ASKING = new Map<string, Promise<void>>()

async function askFacts(names: readonly string[]): Promise<void> {
  const open = names.filter((n) => !ASKING.has(n) && !FACTS.has(n))
  const run = askInTurn(open).finally(() => open.forEach((n) => ASKING.delete(n)))
  for (const n of open) ASKING.set(n, run)
  await Promise.all(new Set(names.flatMap((n) => ASKING.get(n) ?? [])))
}

/** The facts for these names: null until every one has its answer (a failed ask stays null). */
export function useItemFacts(names: readonly string[]): ReadonlyMap<string, ItemRowFacts> | null {
  const [answered, setAnswered] = useState<readonly string[] | null>(null)
  const missing = useMemo(() => names.filter((n) => !FACTS.has(n)), [names])
  useEffect(() => {
    if (missing.length === 0) return undefined
    let alive = true
    askFacts(missing).then(
      () => {
        if (alive) setAnswered(names)
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [names, missing])
  return missing.length === 0 || answered === names ? FACTS : null
}

/** The facts for these items. */
export function useFacts(items: readonly HeldItem[]): ReadonlyMap<string, ItemRowFacts> | null {
  return useItemFacts(useMemo(() => namesToAsk(items), [items]))
}

export interface HeldItemsState {
  items: readonly JudgedItem[]
  /** false until the export has been looked for */
  ready: boolean
  /** there is an export to list */
  exported: boolean
  /** false while main or the quest data has not said what the items are for */
  judged: boolean
  keep: KeepMarks
  /** what the player's plans and wish list read; null until they have loaded */
  reads: PlanReads | null
  /** sets or (null) takes off his price for one of the named item, in the Auction House watchlist */
  setPrice: (name: string, price: number | null) => void
  /** what each remembered loadout has equipped (useLoadoutGear.ts) */
  gear: LoadoutGearView
  /** the classes that can wear an item, by the export's name, when its page lists them (the pending card's class check) */
  classesOf: (name: string) => readonly string[] | undefined
}

/**
 * What the player's plans read (heldItems.ts `noPlanNeeds`): the Quests tab plan and the epic keep list through the
 * con card's and the item warning's own inputs (questNeedsNow.ts `planReads`), and the wish list by `sourceItemKey`,
 * the con card's key. Null until the quest data and the stored progress have loaded: nothing is flagged before.
 */
function usePlanReads(epicsLoaded: boolean): PlanReads | null {
  const { stored, epicKeep } = useNeedsInputs().now
  const list = useWishlist().list
  return useMemo(() => {
    const data = questDataNow()
    const plan = epicsLoaded && data !== null ? planReads(data, { stored, epicKeep }) : null
    if (plan === null) return null
    const wished = new Set(wishKeysOf(list))
    return { plan, wished: (item: string) => wished.has(sourceItemKey(item)) }
  }, [epicsLoaded, stored, epicKeep, list])
}

export function useHeldItems(): HeldItemsState {
  const { sheet, ready } = useCharacterSheet()
  const rows = sheet?.carry.rows ?? NO_ROWS
  const entries = useGearOwnership().payload.entries
  const held = useMemo(() => heldItems([...rows, ...collectionCarryRows(entries)]), [rows, entries])
  const facts = useFacts(held)
  const epics = useEpicOwners()
  const keep = useKeepMarks()
  // His sales with the Parcels window's reads put to them: a sale made while away it named has its price here too.
  const ah = useAuctionHouseSnap()
  const log = useMemo(() => logPrices(ah), [ah])
  const watch = useBazaarWatch()
  const gear = useLoadoutGear()
  const reads = usePlanReads(epics.size > 0)
  const items = useMemo(
    () => {
      const totals = heldTotals(held)
      return held.map((it) => {
        const row = withLoadouts(priced(judge(it, facts?.get(it.item), epics, keep.marks), log, watch.list), gear.tags, totals)
        return reads !== null && noPlanNeeds(row, reads) ? { ...row, noPlan: true as const } : row
      })
    },
    [held, facts, epics, keep.marks, log, watch.list, gear.tags, reads]
  )
  const classesOf = useCallback((name: string) => facts?.get(pageName(name))?.classes, [facts])
  return { items, ready, exported: sheet !== null, judged: facts !== null && epics.size > 0, keep, reads, setPrice: watch.setPrice, gear, classesOf }
}

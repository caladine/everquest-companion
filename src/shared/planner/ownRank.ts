// planner/ownRank.ts: A WORN COPY'S OWN RANK AGAINST THE UPGRADE SLIDER'S, for both Best in slot sheets (Gear and the Pet
// Den; Malkil, 2026-12-28). The slider scores every item at one tier; a worn copy has a rank of its own (` +N`).
//
// 1. ABOVE THE SLIDER, with the sheet's switch on (*"show the item at its equipped level instead of the selected rank"*):
//    the copy is read at its own rank EVERYWHERE the sheet reads it: ranked, scored, totalled, shown, and on the worn side
//    of every compare. One reading, so a card never says +10 over a score worked out at +7. `GearRow.ownRank` marks it.
// 2. BELOW IT, always (*"use a new color to highlight it to indicate that the item can be upgraded to that rank"*):
//    `upgradeTo` says so for a pick that is what is worn there. It is still scored at the slider, like for like.
//
// 3. AT THE SLIDER'S +11 WITH ITS AMPLIFICATION SLOT FILLED, always: what is worn counts its own slot (owner, 2026-12-12), and
//    nothing moves an amplification to another item, so the sheet's picks read that copy amplified as the worn side does,
//    whatever the slider's Amplified box says. Read on the worn side alone, a card scored the worn copy above the same item
//    as its pick. `GearRow.ownAmplified` marks it.
//
// 4. ITS WORN SOCKET EMPTIED, always: the item's own exaltation was taken out, so that copy gives no worn effect, and the pick
//    reads it as it is. `GearRow.ownEmptied` marks it (`gearCompare.sheetWornCell`).
//
// TWO COPIES OF ONE ITEM ARE TWO RANKS: each worn place reads its own copy (`WornRanks.cells`).
//
// PURE, relative value imports (the shared/planner house rule).

import { isAmplified, upgradeStateForTier, withAmplification, type ItemUpgradeState } from '../itemUpgrade'
import { itemTierKey } from '../itemStats'
import type { ItemTiersSnap } from '../types'
import type { GearRow } from './gear'
import type { PlanSlotId } from './types'

/** Is a worn copy at `tier` above the slider? A slider part way to the next tier (+7 and a bit) is still under a +8. */
export const aboveSlider = (tier: number | undefined, state: Pick<ItemUpgradeState, 'full'>): boolean => (tier ?? 0) > state.full

/** The state a worn copy is read at: its own rank when that is above the slider and the switch is `on`, else the slider's. */
export function countedState(state: ItemUpgradeState, tier: number | undefined, on: boolean): ItemUpgradeState {
  return on && aboveSlider(tier, state) ? upgradeStateForTier(tier) : state
}

/** A worn copy's row, already scaled to `countedState`, marked with its rank when it is the copy's own. */
export function markOwnRank(row: GearRow, state: ItemUpgradeState, tier: number | undefined, on: boolean): GearRow {
  return on && aboveSlider(tier, state) && row.notUpgradeable !== true ? { ...row, ownRank: tier } : row
}

/** A worn copy's row, already scaled with its own Amplification, marked when that is what it is read with: the slot is filled and the slider is at +11. */
export function markOwnAmplified(row: GearRow, state: ItemUpgradeState, amplified: boolean): GearRow {
  return amplified && isAmplified(withAmplification(state, true)) && row.notUpgradeable !== true ? { ...row, ownAmplified: true } : row
}

/** Is this worn copy's row its own reading, not the slider's? */
const readsOwn = (row: GearRow): boolean => row.ownRank !== undefined || row.ownAmplified === true || row.ownEmptied === true

/** The lower of two worn copies: by rank, then the one with its Worn socket emptied. */
const lowerCopy = (a: GearRow, b: GearRow): GearRow => ((b.ownRank ?? 0) - (a.ownRank ?? 0) || Number(a.ownEmptied === true) - Number(b.ownEmptied === true)) < 0 ? b : a

/** A worn copy's rank as the export or the pet's check printed it: no `+N` is +0, both always print one above it. */
export interface WornRank {
  tier?: number
  /** the log has merged this item higher since that was read (`mergedSince`), so its rank today is not known */
  mergedSince?: true
}

/** The slider's rank when the worn copy is below it and can be raised to it; undefined when there is nothing to say, or its rank is not known. */
export function upgradeTo(row: Pick<GearRow, 'notUpgradeable'>, worn: WornRank | undefined, full: number): number | undefined {
  return row.notUpgradeable !== true && worn?.mergedSince !== true && (worn?.tier ?? 0) < full ? full : undefined
}

/**
 * Has the log merged this item to a higher rank than the one read at `readAt`? That copy may be the worn one (the owner's
 * pet's belt: +10 in its last check, a +11 made nine days later), and nothing in the log says which. Only a merge raises a rank.
 */
export function mergedSince(tiers: ItemTiersSnap | null, name: string, tier: number | undefined, readAt: number | null | undefined): boolean {
  const seen = tiers?.[itemTierKey(name)]
  return seen?.tier !== undefined && readAt != null && seen.lastAt > readAt && seen.tier > (tier ?? 0)
}

/** The worn copies read as their own (above the slider, amplified, or with the Worn socket emptied), as the Gear sheet's search reads them. */
export interface WornRanks {
  /** each place with a known item: its key, and the copy's row when it is read as its own */
  cells: ReadonlyMap<PlanSlotId, { key: string; row?: GearRow }>
  /** an item every worn copy of which is read as its own, or one of which has its Worn socket emptied: the lowest copy, for a place it is not worn in, and how many are worn */
  elsewhere: ReadonlyMap<string, { row: GearRow; copies: number }>
}

/** `WornRanks` of what is worn (rows from `gearCompare.sheetWornCell`); undefined when every copy is read at the slider. */
export function wornRanks(worn: Iterable<readonly [PlanSlotId, GearRow | undefined]>): WornRanks | undefined {
  const cells = new Map<PlanSlotId, { key: string; row?: GearRow }>()
  const copies = new Map<string, GearRow[]>()
  for (const [cell, row] of worn) {
    if (row === undefined) continue
    cells.set(cell, { key: row.key, ...(readsOwn(row) ? { row } : {}) })
    copies.set(row.key, [...(copies.get(row.key) ?? []), row])
  }
  if (![...cells.values()].some((c) => c.row !== undefined)) return undefined
  const elsewhere = new Map<string, { row: GearRow; copies: number }>()
  for (const [key, rows] of copies) {
    // An emptied copy is the one lower than the slider's reading: beside a full one it must not read full in a place neither is worn in.
    if (!rows.every(readsOwn) && !rows.some((r) => r.ownEmptied === true)) continue
    elsewhere.set(key, { row: rows.reduce(lowerCopy), copies: rows.length })
  }
  return { cells, elsewhere }
}

/**
 * The row the sheet reads for an item in one cell: the copy worn there as its own; in another cell, a worn copy that
 * would move there, but only while `copies` (held, or locked in) are no more than are worn: a second copy out of a bag is not the
 * worn one, so it is read at the slider.
 */
export function rowInCell(row: GearRow, cell: PlanSlotId, ranks: WornRanks | undefined, copies: (key: string) => number): GearRow {
  if (ranks === undefined) return row
  const here = ranks.cells.get(cell)
  if (here?.key === row.key) return here.row ?? row
  const other = ranks.elsewhere.get(row.key)
  return other !== undefined && copies(row.key) <= other.copies ? other.row : row
}

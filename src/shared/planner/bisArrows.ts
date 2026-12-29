// planner/bisArrows.ts — BOWS AND ARROWS ON THE BEST IN SLOT SHEET (owner, 2026-11-25: *"If a bow is
// equipped in the ranged slot an arrow should be equipped in the ammo slot. Arrows should be
// prioritized by highest damage. Elemental damage should also be taken into consideration, but at a
// lesser amount than regular damage."*). The search's rule is in `bisSearch.ts`; this file says what a
// bow and an arrow are and how arrows rank.
//
// MEASURED 2026-11-25 over items.json: 121 RANGE items state `Skill: Archery`; of the AMMO arrows, 11
// state Archery and 46 state no skill at all (`Shardwing Arrow`, DMG 12, the best of them), so an
// AMMO item with no skill and "arrow" in its name is an arrow too. Elemental damage is on four arrows
// (`Fire DMG: 4` and the like, `GearRow.elementalDmg`).
//
// THE BOW FIRES THE ARROW (Malkil, 2026-12-27: *"take into account what the combined damage between the bow and BiS
// arrow is"*): each shot does the bow's DMG and the arrow's, over the bow's delay, so a fast bow gains more from the same
// arrow than a slow one. The arrow's share is a constant over each bow's own delay, so the best arrow is the best one
// for every bow and neither choice waits on the other. No arrow's delay counts (one row states 0, the rest none). A
// throwing weapon is its own ammunition and fires no arrow.
//
// PURE, relative imports (the shared/planner house rule).

import type { ClassAbbr } from '../classCombo'
import { isRecommendable, type GearRow } from './gear'
import { unusableReasons } from './usability'

/** One point of elemental damage on an arrow counts half a point of DMG. */
export const ARROW_ELEMENTAL_WEIGHT = 0.5

const ARCHERY = /archery/i
const ARROW_NAME = /\barrows?\b/i

/** A weapon fired with the Archery skill. */
export function isBow(row: Partial<Pick<GearRow, 'skill'>>): boolean {
  return row.skill !== undefined && ARCHERY.test(row.skill)
}

/** An AMMO item a bow fires: Archery stated, or no skill stated and "arrow" in the name. */
export function isArrow(row: Pick<GearRow, 'slots' | 'skill' | 'name'>): boolean {
  if (!row.slots.includes('AMMO')) return false
  return row.skill === undefined ? ARROW_NAME.test(row.name) : ARCHERY.test(row.skill)
}

/** The arrows among the rows. */
export const arrowsOf = (rows: readonly GearRow[]): GearRow[] => rows.filter(isArrow)

/** What an arrow is ranked by first: DMG, plus elemental damage at `ARROW_ELEMENTAL_WEIGHT`. */
export function arrowRank(row: Pick<GearRow, 'stats' | 'elementalDmg'>): number {
  return (row.stats.DMG ?? 0) + ARROW_ELEMENTAL_WEIGHT * (row.elementalDmg ?? 0)
}

/** Arrows best first: `arrowRank`, then the name. */
export function byArrow<T extends { row: Pick<GearRow, 'stats' | 'elementalDmg' | 'name'> }>(a: T, b: T): number {
  return arrowRank(b.row) - arrowRank(a.row) || a.row.name.localeCompare(b.row.name)
}

/** The arrow a bow's ratio is counted with: its name, and what it adds to a shot (`arrowRank` at the tier it was read at). */
export interface ArrowShare {
  name: string
  damage: number
}

export const arrowShare = (row: Pick<GearRow, 'stats' | 'elementalDmg' | 'name'>): ArrowShare => ({ name: row.name, damage: arrowRank(row) })

type ArrowRow = Partial<GearRow> & Pick<GearRow, 'stats'>

/** Is this row an arrow a player could get and these classes fire (no class picked: any)? */
function firedBy(row: ArrowRow, classes: readonly ClassAbbr[], deity: string | null): row is GearRow {
  if (row.name === undefined || row.slots === undefined || row.flags === undefined) return false
  const r = row as GearRow
  if (!isArrow(r) || !isRecommendable(r) || (r.replacedBy ?? []).length > 0) return false
  return unusableReasons({ classes: r.classes ?? [], deities: r.deities }, { classes, deity, level: null }).length === 0
}

/** The best arrow these classes could fire, following `deity` (null: unknown, or not asked): of the rows `admit` lets in. A reader with the Best in slot choices asks `bisSheet.sheetArrow`. */
export function bestArrow(rows: Iterable<ArrowRow>, classes: readonly ClassAbbr[], { admit = () => true, deity = null }: { admit?: (row: GearRow) => boolean; deity?: string | null } = {}): ArrowShare | undefined {
  let best: { row: GearRow } | undefined
  for (const r of rows) {
    if (!firedBy(r, classes, deity) || !admit(r)) continue
    const one = { row: r }
    if (best === undefined || byArrow(one, best) < 0) best = one
  }
  return best === undefined ? undefined : arrowShare(best.row)
}

/** What one shot's arrow adds to a bow's ratio, over the bow's delay; 0 for anything that fires no arrow, or none to fire. */
export function arrowRatio(item: Pick<GearRow, 'stats'> & Partial<Pick<GearRow, 'skill'>>, arrow: Pick<ArrowShare, 'damage'> | undefined): number {
  const { DMG, DELAY } = item.stats
  if (arrow === undefined || !DMG || !DELAY || !isBow(item)) return 0
  return arrow.damage / DELAY
}

/** Elemental damage a bow itself states, counted like an arrow's, over its delay (no bow in the data states any, 2026-12-27). */
export function bowElementalRatio(item: Pick<GearRow, 'stats'> & Partial<Pick<GearRow, 'skill' | 'elementalDmg'>>): number {
  const { DELAY } = item.stats
  return !DELAY || !isBow(item) ? 0 : ((item.elementalDmg ?? 0) * ARROW_ELEMENTAL_WEIGHT) / DELAY
}

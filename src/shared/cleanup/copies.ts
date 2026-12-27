// cleanup/copies.ts — THE ITEMS HELD AS THE JUDGE COMPARES THEM (fork #59): each held row with its name apart from its
// ` +N`, the gear index's row at that level and at +0, and whether it may stand in for another item. Pure.

import { itemBaseName, itemTierFromName } from '../itemStats'
import { sourceItemKey } from '../itemSources'
import type { GearRow } from '../planner/gear'
import { scaleGearRow } from '../planner/gearScale'
import { usableBy } from '../planner/bisSheet'
import { BEYOND_LEVEL } from '../moteCalc'
import type { CleanupHeld, CleanupWorld } from './types'

/** The held list's own places the judge treats apart (carryAll.ts, heldItems.ts). */
export const WORN = 'worn'
export const SOCKET = 'socket'
export const DEPOT = 'depot'
/** Never listed: worn, in a socket, in the collection book, a currency, on a key ring. Loose is everything else. */
const NOT_LOOSE: ReadonlySet<string> = new Set([WORN, SOCKET, 'collection', 'Currencies', 'keyring'])
export const isLoose = (lane: string): boolean => !NOT_LOOSE.has(lane)

export interface Copy {
  id: string
  /** absent: an item asked about that is not held */
  held?: CleanupHeld
  /** the name without its ` +N` */
  base: string
  key: string
  plus: number
  count: number
  worn: boolean
  /** as gear, at its own level and at +0 */
  row?: GearRow
  even?: GearRow
}

/** The base name of a held row, ` +N` off. */
export const baseOf = (item: string): string => itemBaseName(item)

function scaled(row: GearRow, plus: number): GearRow {
  return scaleGearRow(row, { full: Math.min(plus, BEYOND_LEVEL), fraction: 0 })
}

export function copyOf(world: Pick<CleanupWorld, 'gearOf'>, item: string, held?: CleanupHeld): Copy {
  const base = baseOf(item)
  const plus = itemTierFromName(item) ?? 0
  const row = world.gearOf(base)
  const gear = row !== undefined && row.slots.length > 0 ? { row: scaled(row, plus), even: scaled(row, 0) } : {}
  return { id: held?.id ?? `ask|${item.toLowerCase()}`, ...(held === undefined ? {} : { held }), base, key: sourceItemKey(base), plus, count: held?.count ?? 1, worn: held?.lane === WORN, ...gear }
}

/** Gear only some races or worshippers can wear, or only at a level: whether this character can is not known. */
function limited(row: GearRow): boolean {
  return (row.races.length > 0 && !row.races.includes('ALL')) || row.deities !== undefined || row.flags.some((f) => /required level/i.test(f))
}

/** The held gear another item may be beaten by: loose or worn, not marked Junk, not Excluded, and wearable for sure. */
export function standIns(world: CleanupWorld, copies: readonly Copy[]): Copy[] {
  return copies.filter((c) => {
    if (c.row === undefined || c.held === undefined || (!c.worn && !isLoose(c.held.lane))) return false
    if (c.worn) return true
    return c.held.mark !== 'junk' && !world.excluded(c.base) && !limited(c.row) && usableBy(c.row, [...world.classes, ...world.rules.classes], world.deity)
  })
}

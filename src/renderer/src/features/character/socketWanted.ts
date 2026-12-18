// character/socketWanted.ts — what became of each WANTED focus family in a board plan (2026-12-17,
// a player relayed by the owner: "I would like these X different focus effects ... tell me what to
// equip where"). socketOptimize.ts seats them first; this names, per wanted family in the player's
// order, where it went or why it did not: seated, benched by an earlier wanted family, no socket
// fits, owned but unusable, or not owned. Pure (tests/socketWanted.test.mts).

import type { GearRow } from '../../../../shared/planner/gear'
import type { OwnedExaltation } from '../../../../shared/characterSheet'
import { bestEffectFor, type KindEffect } from './exaltationAudit'
import type { ContestedFamily, Placement, WantedOutcome } from './socketOptimize'

/** The four transferable socket types, as the sheet spells them. */
export const SOCKET_TYPES = ['Focus', 'Click', 'Worn', 'Proc']
const TYPES = SOCKET_TYPES

/** The best owned tier of one family over everything owned, ignoring who can use it: for the
 *  "you own it but cannot use it" line. */
function ownedFamilyGem(owned: readonly OwnedExaltation[], rowByKey: ReadonlyMap<string, GearRow>, family: string): KindEffect & { gemName: string } | null {
  let best: (KindEffect & { gemName: string }) | null = null
  for (const o of owned) {
    const row = rowByKey.get(o.key)
    for (const type of TYPES) {
      const eff = bestEffectFor(row, type)
      if (row === undefined || eff?.family !== family) continue
      if (best === null || eff.tier > best.tier) best = { ...eff, gemName: row.name }
    }
  }
  return best
}

/** What became of each wanted family (see `WantedOutcome`). */
export function wantedOutcomes(
  wanted: readonly string[],
  placements: readonly Placement[],
  contested: readonly ContestedFamily[],
  owned: { list: readonly OwnedExaltation[]; rowByKey: ReadonlyMap<string, GearRow> }
): WantedOutcome[] {
  return wanted.map((family): WantedOutcome => {
    const placement = placements
      .filter((p) => p.family === family)
      .reduce<Placement | undefined>((a, p) => (a === undefined || p.tier > a.tier ? p : a), undefined)
    if (placement !== undefined) {
      return { family, status: 'seated', placement, gemName: placement.gemName, effect: placement.effect }
    }
    const c = contested.find((x) => x.family === family)
    if (c !== undefined) return { family, status: c.noSeat ? 'noSeat' : 'benched', gemName: c.gemName, effect: c.effect }
    const gem = ownedFamilyGem(owned.list, owned.rowByKey, family)
    return gem === null ? { family, status: 'none' } : { family, status: 'unusable', gemName: gem.gemName, effect: gem.effect }
  })
}

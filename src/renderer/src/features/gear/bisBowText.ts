// gear/bisBowText.ts: THE BOW AND ITS ARROW IN WORDS, on the Best in slot tab's RANGE card and its hover (Malkil, 2026-12-27;
// the arithmetic is `planner/bisArrows.ts`).
//
// PURE, relative imports, so the node test runner loads it.

import { arrowRatio, bowElementalRatio, isBow, type ArrowShare } from '../../../../shared/planner/bisArrows'
import type { GearRow } from '../../../../shared/planner/gear'

/**
 * A BOW'S TWO FACTS ON THE RANGE CARD (Malkil, 2026-12-27: *"Don't forget to show individual item stats on the Best in Slot
 * tab while also reflecting this interaction"*): its own DMG, delay and ratio, and the ratio it is ranked by with the
 * arrow named. Undefined for anything that fires no arrow, or states no ratio.
 */
export function bowText(row: Pick<GearRow, 'stats' | 'skill' | 'elementalDmg'>, arrow: ArrowShare | undefined): { own: string; ownRatio: string; joined: string } | undefined {
  const { DMG, DELAY } = row.stats
  if (!isBow(row) || !DMG || !DELAY) return undefined
  const ratio = DMG / DELAY
  const own = `DMG ${String(DMG)}, delay ${String(DELAY)}, ratio ${ratio.toFixed(2)}`
  const joined = arrow === undefined ? 'No arrow to count with it.' : `With ${arrow.name}: ratio ${(ratio + bowElementalRatio(row) + arrowRatio(row, arrow)).toFixed(2)}`
  return { own: `Bow alone: ${own}`, ownRatio: ratio.toFixed(2), joined }
}

/** Behind the RANGE hover's Details: what the arrow adds, to the worn bow as to the best one. */
export const bowArrowHint = (arrow: ArrowShare): string => `Each bow's ratio counts ${arrow.name}, the arrow in Ammo (${String(arrow.damage)} damage, elemental at half), over the bow's own delay; the worn bow's too.`

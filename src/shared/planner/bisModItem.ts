// planner/bisModItem.ts: THE BEST ITEM WITH A SKILL MOD THAT COUNTS, when the Best in slot card shows neither it nor a better
// place for it (Malkil, 2026-12-27; `BisCell.modItem`).
//
// PURE, type-only imports of the sheet (it imports this).

import type { Scored } from './bisLoadout'
import type { BisCell, BisPick } from './bisSheet'
import { isAnyCell, type PlanSlotId } from './types'

/** Best first in a cell: damage first, then the score, then the name. */
export const byScore = (a: BisPick, b: BisPick): number => (b.damageFirst ?? 0) - (a.damageFirst ?? 0) || b.score - a.score || a.row.name.localeCompare(b.row.name)

/** `BisCell.modItem`: read only in a cell that has such an item, so the rest cost nothing. Not in an Any slot (every slot's item is offered there), nor while aiming for targets, which count no mod. */
export function modItemOf(cell: PlanSlotId, { list, taken, aim, shown }: { list: readonly Scored[]; aim?: BisCell['aim']; taken?: ReadonlySet<string>; shown: readonly (string | undefined)[] }, read: (s: Scored) => BisPick): Pick<BisCell, 'modItem'> {
  if (isAnyCell(cell) || cell === 'AMMO' || aim !== undefined) return {}
  const counts = (s: Scored): boolean => s.terms.some((t) => t.chip === 'SKILL_MOD' && t.points !== 0)
  const open = list.filter((s) => taken?.has(s.key) !== true)
  const below = open.filter((s) => counts(s) && !shown.includes(s.key))
  if (below.length === 0) return {}
  const [best] = below.map(read).sort(byScore)
  return { modItem: { pick: best, place: 1 + open.filter((s) => s.key !== best.row.key && byScore(read(s), best) < 0).length, of: open.length } }
}

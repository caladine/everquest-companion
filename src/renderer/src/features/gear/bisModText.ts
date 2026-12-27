// gear/bisModText.ts: WHERE AN ITEM'S SKILL MODS SHOW ON THE BEST IN SLOT TAB beside their own line (`bisText.skillModLabel`):
// the row for one below the next five, and the line under the totals (Malkil, 2026-12-27: *"I still don't see skill mods
// making any sort of difference in gear in the BiS calculator"*).
//
// PURE, relative imports, so the node test runner loads it.

import type { GearRow } from '../../../../shared/planner/gear'
import { skillModParts, type SkillModBoard } from '../../../../shared/planner/bisSkillMods'
import { skillModLabel } from './bisText'

/** What the numbers on a skill mod's line are, after its note. */
export const SKILL_MOD_UNITS = 'The number after \u2248 is points of that stat (Attack, AC), not points of the skill; the last one is its share of this score.'

/** One side of the totals' skill mod line: `Pawbusting Gloves: Offense skill 5% ≈ +11 Attack, +11.7 score`, or `none`. */
function modSide(rows: readonly Pick<GearRow, 'name' | 'skillMods'>[], board: SkillModBoard): string {
  const said = rows.flatMap((r) => {
    const label = skillModLabel(skillModParts(r.skillMods, board))
    return label === undefined ? [] : [`${r.name}: ${label}`]
  })
  return said.length === 0 ? 'none' : said.join('; ')
}

/** Under the totals: the skill mods the two loadouts' scores count, which no row of the table shows (Malkil, 2026-12-27). Undefined with the chip in Unassigned. */
export function modTotalsText(best: readonly Pick<GearRow, 'name' | 'skillMods'>[], worn: readonly Pick<GearRow, 'name' | 'skillMods'>[], board: SkillModBoard): string | undefined {
  if (board.setup.board.SKILL_MOD === 'Off') return undefined
  return `Skill mods counted in the scores, not in the rows above. Best: ${modSide(best, board)}. Worn: ${modSide(worn, board)}.`
}

/** `17th of 178 here`: where an item shown for its skill mod stands in its slot. */
export function placeText(place: number, of: number): string {
  const [tens, ones] = [place % 100, place % 10]
  const end = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][ones] ?? 'th')
  return `${String(place)}${end} of ${String(of)} here`
}

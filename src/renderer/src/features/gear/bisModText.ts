// gear/bisModText.ts: WHERE AN ITEM'S SKILL MODS SHOW ON THE BEST IN SLOT TAB beside their own line (`bisText.skillModLabel`):
// the row for one below the next five, and the line under the totals (Malkil, 2026-12-27: *"I still don't see skill mods
// making any sort of difference in gear in the BiS calculator"*).
//
// PURE, relative imports, so the node test runner loads it.

import type { GearRow } from '../../../../shared/planner/gear'
import { skillModParts, type SkillModBoard } from '../../../../shared/planner/bisSkillMods'
import type { BisCell } from '../../../../shared/planner/bisSheet'
import { isSkillModMeasured } from '../../../../shared/planner/skillModWorth'
import { cellLabel } from './bisText'

/** What the numbers on a skill mod's line are, after its note. */
export const SKILL_MOD_UNITS = 'The number after \u2248 is points of that stat (Attack, AC), not points of the skill; the last one is its share of this score.'

type ModRow = Pick<GearRow, 'name' | 'skillMods'>

/** `Offense 5% = +11.7`: an item's counted mods with their share of its score, an estimate marked. Undefined when none counts. */
function modShort(row: ModRow, board: SkillModBoard): string | undefined {
  const parts = skillModParts(row.skillMods, board)
  if (parts.length === 0) return undefined
  return parts.map((p) => `${p.mod.skill} ${String(p.mod.percent)}% = +${p.points.toFixed(1)}${isSkillModMeasured(p.mod.skill) ? '' : ' (est.)'}`).join(', ')
}

/** One loadout's items with a counted mod: `Pawbusting Gloves (Offense 5% = +11.7)`, or `none`. */
function modSide(rows: readonly ModRow[], board: SkillModBoard): string {
  const said = rows.flatMap((r) => {
    const mods = modShort(r, board)
    return mods === undefined ? [] : [`${r.name} (${mods})`]
  })
  return said.length === 0 ? 'none' : said.join(', ')
}

/** The best placed item with a counted mod that is no pick: by place in its slot, then by score. */
function bestPlaced(cells: readonly Pick<BisCell, 'cell' | 'modItem'>[]): { cell: BisCell['cell']; at: NonNullable<BisCell['modItem']> } | undefined {
  return cells
    .flatMap(({ cell, modItem }) => (modItem === undefined ? [] : [{ cell, at: modItem }]))
    .sort((a, b) => a.at.place - b.at.place || b.at.pick.score - a.at.pick.score)
    .at(0)
}

/**
 * Under the totals, with every card closed: the skill mods the two loadouts' scores count, which no row of the table shows,
 * and when the best loadout has none, the item with one that came closest (Malkil, 2026-12-27: "Best: none. Worn: none."
 * still told him nothing). Undefined with the chip in Unassigned.
 */
export function modTotalsText({ best, worn, cells }: { best: readonly ModRow[]; worn: readonly ModRow[]; cells: readonly Pick<BisCell, 'cell' | 'modItem'>[] }, board: SkillModBoard): string | undefined {
  if (board.setup.board.SKILL_MOD === 'Off') return undefined
  const has = modSide(best, board)
  const near = has === 'none' ? bestPlaced(cells) : undefined
  const mods = near === undefined ? undefined : modShort(near.at.pick.row, board)
  const next = near === undefined || mods === undefined ? '' : ` Best with a mod: ${near.at.pick.row.name}, ${nth(near.at.place)} for ${slotWord(near.cell)}, ${mods}.`
  return `Skill mods in the scores: best ${has}, worn ${modSide(worn, board)}.${next}`
}

/** `Hands`, `Ear 1`: a card's label inside a sentence. */
const slotWord = (cell: BisCell['cell']): string => cellLabel(cell).charAt(0) + cellLabel(cell).slice(1).toLowerCase()

/** `9th`. */
function nth(place: number): string {
  const [tens, ones] = [place % 100, place % 10]
  return `${String(place)}${tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][ones] ?? 'th')}`
}

/** `17th of 178 here`: where an item shown for its skill mod stands in its slot. */
export function placeText(place: number, of: number): string {
  return `${nth(place)} of ${String(of)} here`
}

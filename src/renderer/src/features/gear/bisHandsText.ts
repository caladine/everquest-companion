// gear/bisHandsText.ts: THE WEAPON WORN IN HANDS (Celestial Fists) on the Best in slot tab: what an empty hand's card and
// hover show for it, and its weapon numbers in HANDS (owner, 2026-12-28: "cestial fists isn't showing the damage, delay,
// ratio, etc"). The rule is `planner/handsWeapon.ts`, the numbers the sheet's own (`BisCell.swingsFromHands`).
//
// PURE, relative imports, so the node test runner loads it.

import type { BisCell } from '../../../../shared/planner/bisSheet'
import type { GearRow } from '../../../../shared/planner/gear'
import { HAND_SWING_KEY, handsWeaponLabel, isHandSwing, isHandsWeapon } from '../../../../shared/planner/handsWeapon'
import type { PlanSlotId } from '../../../../shared/planner/types'
import { gearRatio } from '../../../../shared/planner/gearScale'
import { weaponNumbers } from './bisWeaponText'
import type { WornCell } from './gearCompare'

/** What a cell stands for in its hover: its item, or for a hand left empty the swing of the weapon in Hands. */
export const shownPick = (cell: BisCell): BisCell['pick'] => cell.pick ?? cell.swingsFromHands

/** `Swings in an empty hand: DMG 22, delay 26, ratio 0.85`; undefined for anything but a weapon worn in Hands. */
export function handsWeaponText(row: GearRow | undefined): string | undefined {
  const own = row === undefined || !isHandsWeapon(row) ? undefined : weaponNumbers(row.stats)
  return own === undefined ? undefined : `Swings in an empty hand: ${own}`
}

/** The empty hand's card: `Left empty: Celestial Fists (Hands) swings here: DMG 22, delay 26, ratio 0.85.` */
export function handSwingText(row: GearRow): string {
  return `Left empty: ${row.name} swings here: ${weaponNumbers(row.stats) ?? 'its own DMG and delay'}.`
}

/** What `wornBetterText` reads: the empty hand, what is worn in it and in HANDS, and the slider's rank. */
export interface EmptyHand {
  swing: GearRow | undefined
  worn: WornCell | undefined
  hands: WornCell | undefined
  plus: number
}

/**
 * WHY A HAND IS LEFT EMPTY THOUGH THE WEAPON WORN IN IT IS BETTER TODAY (owner, 2026-12-29: *"now the app is recommending no
 * +11 wu in main hand when i have CF +7, that makes no sense"*). The sheet scores both at the slider's rank; as worn, the
 * weapon's own ratio is the higher. So the card gives each ratio with the rank it is read at, then the worn one's, and what
 * counts it: "Keep higher ranks" when that is enough, else the Hands weapon has to be raised to the slider's rank first.
 * Undefined when the worn weapon is not better, or a rank is not known (merged since the export).
 */
export function wornBetterText({ swing, worn, hands, plus }: EmptyHand): string | undefined {
  const [counted, wornCounted, today] = [ratioAt(swing, plus), ratioAt(worn?.row, plus), todayRatio(worn)]
  if (worn === undefined || counted === undefined || wornCounted === undefined || today === undefined) return undefined
  const fists = swing?.key === `${hands?.row?.key ?? ''}${HAND_SWING_KEY}` ? todayRatio(hands) : undefined
  const why = whyWorn({ worn, plus, today, fists, counted: counted.ratio })
  return why === undefined ? undefined : `${counted.text}, ${wornCounted.text}. ${why}`
}

/** The worn weapon's own ratio, and what would count it; `fists` is the Hands weapon's as worn. */
function whyWorn({ worn, plus, today, fists, counted }: { worn: WornCell; plus: number; today: number; fists: number | undefined; counted: number }): string | undefined {
  if (countedByRank(worn, plus) && today > Math.max(counted, fists ?? 0)) return `Your +${String(worn.tier)} is ${today.toFixed(2)}: turn on Keep higher ranks to count it.`
  if (fists === undefined || today <= fists || today > counted) return undefined
  return `Today yours are ${fists.toFixed(2)} and ${today.toFixed(2)}: keep ${worn.name} until the upgrade.`
}

/** Would Keep higher ranks read this worn copy higher: its rank is above the slider and is not what it is read at already? */
const countedByRank = (worn: WornCell, plus: number): boolean => worn.row?.ownRank === undefined && (worn.tier ?? 0) > plus

/** A row's ratio as the sheet reads it, and the words for it: `Celestial Fists +7 ratio 1.42`. */
function ratioAt(row: GearRow | undefined, plus: number): { ratio: number; text: string } | undefined {
  const ratio = ratio2(gearRatio(row?.stats ?? {}))
  if (row === undefined || ratio === undefined) return undefined
  const name = isHandSwing(row) ? row.name.slice(0, -handsWeaponLabel('').length) : row.name
  return { ratio, text: `${name} +${String(row.ownRank ?? plus)} ratio ${ratio.toFixed(2)}` }
}

/** A worn copy's ratio at the rank it has; undefined when the log has merged it since the export, so its rank is not known. */
const todayRatio = (worn: WornCell | undefined): number | undefined => (worn?.mergedSince === true ? undefined : ratio2(worn?.ratioToday))

/** A ratio as the sheet ranks by it, to two places. */
const ratio2 = (ratio: number | undefined): number | undefined => (ratio === undefined ? undefined : Math.round(ratio * 100) / 100)

/** Under the hover's table: in a hand, that the best is to leave it empty; in HANDS, each side's weapon numbers. */
export function handsNotes(cell: PlanSlotId, best: GearRow | undefined, worn: GearRow | undefined): string[] {
  if (best !== undefined && isHandSwing(best)) return [handSwingText(best)]
  if (cell !== 'HANDS') return []
  const said = (row: GearRow | undefined): string[] => {
    const text = handsWeaponText(row)
    return row === undefined || text === undefined ? [] : [`${row.name}. ${text}`]
  }
  return [...said(best), ...said(worn)]
}

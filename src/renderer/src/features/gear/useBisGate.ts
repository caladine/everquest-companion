// gear/useBisGate.ts: WHICH ITEMS THE BEST IN SLOT CHOICES LET IN, one copy for its two readers: the sheet itself
// (useBisSheet.ts) and the Gear tab's BEST column, whose bows count the arrow the sheet puts in Ammo (2026-12-27).

import { useMemo, useState } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import type { ItemUpgradeState } from '@shared/itemUpgrade'
import { arrowsOf } from '@shared/planner/bisArrows'
import { sheetArrow } from '@shared/planner/bisSheet'
import type { GearRow } from '@shared/planner/gear'
import type { TierSetup } from '@shared/planner/tierChips'
import { withArrow, withMana, type TierModel } from '@shared/planner/tierWeights'
import { kept, type Kept } from '../../lib/kept'
import { useEraView } from '../../lib/useEraFilter'
import { useDeity } from '../character/useDeity'
import { activeSetup, readBisPrefs, type BisPrefs } from './bisPrefs'
import { ownedCopies } from './bisText'
import { useExcludedItems } from './excludedItems'
import { scaleAll } from './gearFilter'
import { useEraHidden, useLeftOut } from './gearData'
import type { GearOwnershipMap } from './gearOwnership'
import { useLockedItems } from './lockedItems'
import { useManaSide } from './manaSide'
import { useAmbidexterity, useLoggedSkills, useObtainableGate, useTierModel, type ObtainableGate } from './useBisData'

export interface BisRowGate {
  /** the Era menu's releases bind every row, held, looted and worn too (`BisOptions.listed`; owner, 2026-12-14) */
  listed: ((r: GearRow) => boolean) | undefined
  /** the copies the character holds, by item key */
  held: ReadonlyMap<string, number>
  /** `held` while Owned only is on, else undefined */
  owned: ReadonlyMap<string, number> | undefined
  /** the era and Obtainable rules a held copy passes anyway (`bisAdmits`) */
  admit: (r: GearRow) => boolean
  obtain: ObtainableGate
}

/** The tab's stored choices as `bisAdmits` asks them, each kept across remounts so the sheet's cache holds (lib/kept.ts). */
export function useBisGate(rows: readonly GearRow[], prefs: BisPrefs, map: GearOwnershipMap | null): BisRowGate {
  const { eraUnconfirmed } = useEraHidden()
  const leftOut = useLeftOut(useEraView('bis', !prefs.era))
  const listed = kept(LISTED, [leftOut], () => (leftOut === undefined ? undefined : (r: GearRow): boolean => !leftOut(r)))
  const held = kept(HELD, [map], () => ownedCopies(map))
  // Current era here is the Recommended tab's rule: only a positive in-era (`eraUnconfirmed`); a held copy passes anyway (`bisAdmits`).
  // Obtainable (owner, 2026-11-29): a source within reach (the Level box or the highest level ever, plus the margin), crafted, or no stated level at all (`planner/bisObtainable`).
  const obtain = useObtainableGate(rows, { on: prefs.obtainable, level: prefs.level, margin: prefs.obtainableMargin, eraOnly: prefs.era })
  const admit = kept(ADMIT, [prefs.era, eraUnconfirmed, obtain.admit], () => {
    const era = (r: GearRow): boolean => !(prefs.era && eraUnconfirmed(r))
    const reach = obtain.admit
    return reach === undefined ? era : (r: GearRow) => era(r) && reach(r)
  })
  return { listed, held, owned: prefs.owned ? held : undefined, admit, obtain }
}

const LISTED: Kept<((r: GearRow) => boolean) | undefined> = { last: null }
const HELD: Kept<ReadonlyMap<string, number>> = { last: null }
const ADMIT: Kept<(r: GearRow) => boolean> = { last: null }

/** What the Gear tab's BEST column scores by: the board in force and its model. */
export interface TierScoring {
  model: TierModel
  setup: TierSetup
}

/**
 * THE BEST COLUMN'S BOARD: the one the Best in slot tab stores, or the default for the classes picked
 * when the player has never touched it. Read once per mount (the two tabs are never on screen
 * together, and each tab switch remounts the view). A bow's ratio counts the arrow that tab's Ammo card holds, by its
 * choices and not this tab's filters (its Era menu, Owned only, Obtainable, Deity, Exclude and locks), at the slider's
 * `state` as the bow is (Malkil, 2026-12-27; `bisSheet.sheetArrow`). The Ratio column stays the item's own.
 */
export function useTierScoring(rows: readonly GearRow[], classes: readonly ClassAbbr[], state: ItemUpgradeState, map: GearOwnershipMap | null): TierScoring {
  const [prefs] = useState<BisPrefs>(readBisPrefs)
  const ambidexterity = useAmbidexterity(prefs.ambidexterity).rank
  const skills = useLoggedSkills()
  const anySide = useTierModel(rows, classes, prefs.level, { ambidexterity, skills })
  // Classes that cast from both INT and WIS: the one the Best in slot sheet found to give the mana (`manaSide.ts`).
  const side = useManaSide(classes)
  const { listed, held, owned, admit } = useBisGate(rows, prefs, map)
  const known = useDeity()
  const deity = prefs.deityOn ? known : null
  const excluded = useExcludedItems().keys
  const locked = useLockedItems().locks
  const arrows = useMemo(() => scaleAll(arrowsOf(rows), state), [rows, state])
  const arrow = useMemo(() => sheetArrow({ rows: arrows, classes, deity, admit, listed, owned, held, excluded, locked }), [arrows, classes, deity, admit, listed, owned, held, excluded, locked])
  const model = withArrow(side === undefined ? anySide : withMana(anySide, side), arrow)
  const key = classes.join(' ')
  return useMemo(() => ({ model, setup: activeSetup(prefs, key === '' ? [] : (key.split(' ') as ClassAbbr[])) }), [model, prefs, key])
}

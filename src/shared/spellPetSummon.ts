// spellPetSummon.ts - THE SPELL THAT SUMMONS YOUR PET, IN THE SUGGESTED SETS.
//
// Owner, 2026-12-30, on the pet's gem in Combat: "See the pet spell to me is useless, unless it dies why would I waste
// a spell slot?" So Combat gives the summon only a gem nothing else wants (spellCombatProc.ts), and the Pet set lists it
// first, before the buffs you cast on the pet. Both name the same spell: the newest lasting summon the Lines tab lists.
//
// A SHORT SUMMON IS NOT YOUR PET (`SHORT_SUMMONS`). It fights one target and is gone, so it is not cast before the fight,
// is not in the Pet set and does not show the Pet chip. Combat gives it a gem only after the pet, when one is still left.
//
// IT IS NOT A BUFF. The Pet set's stacking solve, totals and left-out list never see it (spellSetBuffSide.ts).
//
// Pure. Tests: tests/spellPetSummon.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import type { LineRefPick } from './spellLineRef'
import { hasPetBuffs } from './spellSetBuffSide'

/**
 * The summons that last seconds or one fight, by catalog name. Read 2026-12-30 off the client's spells_us.txt and
 * dbstr_us.txt for every summon in the catalog:
 *   Rage of Zomm, Dyzil`s Deafening Decoy: effect 152, a pet with a set life (18 and 30 seconds).
 *   Unswerving Hammer, Flaming Sword of Xuzl: effect 33, as a lasting pet has, but the description says it attacks
 *   your target until either it or the target dies.
 *
 * Named, because nothing the app reads at runtime tells them apart: the catalog states no life for a summon, and the client
 * spell views keep the effect slots only of a spell with a length, which a summon has not. Views that kept effect 152 would
 * replace the first two names. The other two stay: only their description says it.
 */
export const SHORT_SUMMONS: ReadonlySet<string> = new Set(['Rage of Zomm', 'Dyzil`s Deafening Decoy', 'Unswerving Hammer', 'Flaming Sword of Xuzl'])

/** A spell that summons a pet, a short one too, not one cast on the pet. */
export function isPetSummon(s: Pick<UnlockSpell, 'upgradeCategory' | 'targetType'>): boolean {
  return s.upgradeCategory === 'pet' && s.targetType !== 'Pet'
}

/** The summons among the Lines tab's rows (`rows`, by name), newest first: the lasting pets, and the short ones. */
export function listedSummons(spells: readonly UnlockSpell[], rows: ReadonlyMap<string, LineRefPick>): { lasting: LineRefPick[]; short: LineRefPick[] } {
  const picks = spells.filter(isPetSummon).flatMap((s) => rows.get(s.name) ?? [])
  picks.sort((a, b) => b.gainedAt - a.gainedAt || a.name.localeCompare(b.name))
  return { lasting: picks.filter((p) => !SHORT_SUMMONS.has(p.name)), short: picks.filter((p) => SHORT_SUMMONS.has(p.name)) }
}

/** Whether these classes have anything for the Pet set at this level, a lasting summon or a buff for the pet: the Pet chip shows when so. */
export function hasPetSpells(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): boolean {
  const casts = (s: UnlockSpell): boolean => s.outOfEra !== true && s.at.some((p) => classes.includes(p.cls) && p.level <= level)
  return spells.some((s) => isPetSummon(s) && !SHORT_SUMMONS.has(s.name) && casts(s)) || hasPetBuffs(spells, classes, level)
}

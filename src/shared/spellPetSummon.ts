// spellPetSummon.ts - THE SPELL THAT SUMMONS YOUR PET, IN THE SUGGESTED SETS.
//
// Owner, 2026-12-30, on the pet's gem in Combat: "See the pet spell to me is useless, unless it dies why would I waste
// a spell slot?" So Combat gives the summon only a gem nothing else wants (spellCombatProc.ts), and the Pet set lists it
// first, before the buffs you cast on the pet. Both name the same spell: the newest summon the Lines tab lists.
//
// IT IS NOT A BUFF. The Pet set's stacking solve, totals and left-out list never see it (spellSetBuffSide.ts).
//
// Pure. Tests: tests/spellPetSummon.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import type { LineRefPick } from './spellLineRef'
import { hasPetBuffs } from './spellSetBuffSide'

/** A spell that summons a pet, not one cast on the pet. */
export function isPetSummon(s: Pick<UnlockSpell, 'upgradeCategory' | 'targetType'>): boolean {
  return s.upgradeCategory === 'pet' && s.targetType !== 'Pet'
}

/** The newest summon among the Lines tab's rows (`rows`, by name); undefined with none. */
export function newestSummon(spells: readonly UnlockSpell[], rows: ReadonlyMap<string, LineRefPick>): LineRefPick | undefined {
  const picks = spells.filter(isPetSummon).flatMap((s) => rows.get(s.name) ?? [])
  return picks.sort((a, b) => b.gainedAt - a.gainedAt || a.name.localeCompare(b.name)).at(0)
}

/** Whether these classes have anything for the Pet set at this level, a summon or a buff for the pet: the Pet chip shows when so. */
export function hasPetSpells(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): boolean {
  const casts = (s: UnlockSpell): boolean => s.outOfEra !== true && s.at.some((p) => classes.includes(p.cls) && p.level <= level)
  return spells.some((s) => isPetSummon(s) && casts(s)) || hasPetBuffs(spells, classes, level)
}

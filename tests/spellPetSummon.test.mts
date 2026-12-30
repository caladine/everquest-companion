// THE PET SUMMON IN THE PET SET (src/shared/spellPetSummon.ts, wired in src/shared/spellSetSuggest.ts). Owner, 2026-12-30:
// "See the pet spell to me is useless, unless it dies why would I waste a spell slot?" Combat's side: spellCombatProc.test.mts.
//
// THE CLAIM UNDER TEST: the Pet set lists the newest summon first; the pet buffs' solve, totals and left-out list are what
// they are without it; the Pet chip shows exactly when the Pet set has something.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { CLASS_ABBRS } from '../src/shared/classCombo'
import { liftedUnlocks } from '../src/shared/spellEra'
import { hasPetSpells, isPetSummon, SHORT_SUMMONS } from '../src/shared/spellPetSummon'
import { hasPetBuffs } from '../src/shared/spellSetBuffSide'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = liftedUnlocks(buildLevelUnlocks())
const NO_SUMMONS = { ...REAL, spells: REAL.spells.filter((s) => !isPetSummon(s)) }

test('the summon is first, one of them, and the pet buffs are solved as if it were not there', () => {
  for (const [classes, level, summon] of [
    [['WAR', 'SHM', 'MNK'], 55, 'Spirit of the Howler'],
    [['MAG', 'NEC', 'BST'], 60, 'Greater Vocaration: Water'],
    [['MNK', 'NEC', 'SHM'], 60, 'Emissary of Thule']
  ] as const) {
    const pet = suggestSpellSet(REAL, classes, level, { kind: 'pet' })
    const buffs = suggestSpellSet(NO_SUMMONS, classes, level, { kind: 'pet' })
    assert.equal(`${pet.gems[0].name}: ${pet.gems[0].why}`, `${summon}: Pet summon`)
    assert.ok(buffs.gems.length > 0)
    assert.deepEqual(pet.gems.slice(1), buffs.gems)
    assert.deepEqual(pet.buffs, buffs.buffs)
  }
})

test('a class with a summon and no pet buff has a Pet set of the summon alone', () => {
  assert.equal(hasPetBuffs(REAL.spells, ['SHM'], 32), false)
  const s = suggestSpellSet(REAL, ['SHM'], 32, { kind: 'pet' })
  assert.deepEqual(s.gems.map((g) => g.name), ['Companion Spirit'])
  assert.equal(s.buffs?.read.total, 0, 'no buff, so the pane draws no totals and no stacking line')
})

test('every short summon on the list is a pet summon in the catalog, by that exact name', () => {
  for (const name of SHORT_SUMMONS) assert.ok(REAL.spells.some((s) => s.name === name && isPetSummon(s)), name)
})

test('a short summon is never the pet: the newest lasting one is, and Wizard and Cleric have no Pet set', () => {
  const petSet = (cls: 'MAG' | 'WIZ' | 'CLR', level: number): string[] => suggestSpellSet(REAL, [cls], level, { kind: 'pet' }).gems.map((g) => g.name)
  assert.equal(petSet('MAG', 55)[0], 'Vocarate: Water')
  assert.equal(petSet('MAG', 56)[0], 'Vocarate: Water')
  for (const [cls, level] of [['MAG', 55], ['MAG', 56], ['MAG', 60], ['WIZ', 60], ['CLR', 55]] as const) {
    assert.deepEqual(petSet(cls, level).filter((n) => SHORT_SUMMONS.has(n)), [], `${cls} ${String(level)}`)
  }
  for (const [cls, level] of [['WIZ', 60], ['CLR', 55]] as const) {
    assert.deepEqual(petSet(cls, level), [])
    assert.equal(hasPetSpells(REAL.spells, [cls], level), false)
  }
})

test('the Pet chip shows exactly when the Pet set has a spell, every class at every level', () => {
  for (const cls of CLASS_ABBRS) {
    for (let level = 1; level <= 60; level++) {
      const { gems } = suggestSpellSet(REAL, [cls], level, { kind: 'pet' })
      assert.equal(hasPetSpells(REAL.spells, [cls], level), gems.length > 0, `${cls} ${String(level)}`)
    }
  }
  assert.equal(hasPetSpells(REAL.spells, [], 60), false)
})

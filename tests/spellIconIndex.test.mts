// The Buffs tab's spell icons (owner, 2026-12-21: "add the spell icons to the buffs page"): a buff is
// known by its name only, so its icon id is looked up by name in the level-unlock dataset the Spells
// tab already reads its icons from. src/shared/spellIconIndex.ts.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spellIconIndex } from '../src/shared/spellIconIndex'
import type { UnlockSpell } from '../src/shared/levelUnlocks'

const spell = (name: string, iconId?: number): UnlockSpell => ({ name, at: [], ...(iconId === undefined ? {} : { iconId }) })

test('a buff name finds its icon, folded the way the timer rows fold it', () => {
  const iconOf = spellIconIndex({ spells: [spell('Spirit of Wolf', 63), spell("Talisman of Tnarg", 120)] })
  assert.equal(iconOf('Spirit of Wolf'), 63)
  assert.equal(iconOf('spirit of wolf '), 63)
  assert.equal(iconOf('Talisman of Tnarg'), 120)
})

test('a ranked name falls back to the rank-less spell', () => {
  const iconOf = spellIconIndex({ spells: [spell('Stoicism', 40)] })
  assert.equal(iconOf('Stoicism IV'), 40)
})

test('an exact name wins over a rank-less match', () => {
  const iconOf = spellIconIndex({ spells: [spell('Stoicism', 40), spell('Stoicism IV', 41)] })
  assert.equal(iconOf('Stoicism IV'), 41)
})

test('no icon stated, or a name the dataset does not place: undefined (the empty box)', () => {
  const iconOf = spellIconIndex({ spells: [spell('Clarity')] })
  assert.equal(iconOf('Clarity'), undefined)
  assert.equal(iconOf('Elixir of Speed'), undefined)
})

test('a withdrawn spell answers too, after the live ones', () => {
  const iconOf = spellIconIndex({ spells: [spell('Shield', 5)], withdrawn: [spell('Shield', 9), spell('Old Ward', 77)] })
  assert.equal(iconOf('Shield'), 5)
  assert.equal(iconOf('Old Ward'), 77)
})

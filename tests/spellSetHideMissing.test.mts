// HIDE MISSING on the Suggested set (src/shared/spellSetOverrides.ts `outOfSolve`, asked by spellSetSuggest.ts). The
// owner, 2026-12-27: "maybe spell sets needs a hide missing so it only suggest what they have". On, only spells the
// player is known to have are theirs to cast, so an older spell they hold takes the gem of a newer one they lack.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { liftUnlockEra } from '../src/shared/spellEra'
import { isKnown, knownSpells } from '../src/shared/spellSetKnown'
import { outOfSolve } from '../src/shared/spellSetOverrides'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = liftUnlockEra(buildLevelUnlocks(), 'kunark')
const MSW = ['MNK', 'SHM', 'WAR'] as never
const HELD = ['Talisman of Altuna', 'Strength', 'Guardian', 'Spirit of Wolf', 'Resist Magic', 'Malosi', 'Envenomed Bolt']
const known = knownSpells({ scribed: HELD })

test('off, the set names spells the player lacks; on, every gem is one they have', () => {
  assert.ok(known !== null)
  const off = suggestSpellSet(REAL, MSW, 55, { kind: 'buff', known })
  assert.ok(off.gems.some((g) => g.seen === false), 'off: a missing spell is suggested and marked')
  const on = suggestSpellSet(REAL, MSW, 55, { kind: 'buff', known, ownedOnly: true })
  assert.ok(on.gems.length > 0)
  for (const g of on.gems) assert.ok(isKnown(g.name, known), `${g.name} is one of theirs`)
  assert.equal(on.unseen, 0)
})

test('an older spell they hold takes the gem of the newer one they lack', () => {
  const off = suggestSpellSet(REAL, MSW, 55, { kind: 'buff', known }).gems.map((g) => g.name)
  assert.ok(off.includes('Talisman of Kragg') && !off.includes('Talisman of Altuna'))
  const on = suggestSpellSet(REAL, MSW, 55, { kind: 'buff', known, ownedOnly: true }).gems.map((g) => g.name)
  assert.ok(on.includes('Talisman of Altuna') && !on.includes('Talisman of Kragg'), on.join(', '))
  assert.ok(on.includes('Spirit of Wolf'), 'Spirit of Wolf, with no Bih`Li to replace it')
  const combat = suggestSpellSet(REAL, MSW, 60, { kind: 'damage', known, ownedOnly: true }).gems.map((g) => g.name)
  assert.ok(combat.includes('Malosi') && !combat.includes('Malosini'), combat.join(', '))
})

test('with nothing known of their spells nothing is hidden: the set is the plain one', () => {
  const plain = suggestSpellSet(REAL, MSW, 55, { kind: 'buff' }).gems.map((g) => g.name)
  const asked = suggestSpellSet(REAL, MSW, 55, { kind: 'buff', known: null, ownedOnly: true }).gems.map((g) => g.name)
  assert.deepEqual(asked, plain)
  assert.equal(outOfSolve({ ownedOnly: true, known: null }, 'buff'), undefined)
})

test('the player\'s own exclusions still count beside it', () => {
  const out = outOfSolve({ ownedOnly: true, known, overrides: { excluded: { buff: ['Strength'] } } }, 'buff')
  assert.ok(out !== undefined && out('Strength') && out('Talisman of Kragg') && !out('Guardian'))
})

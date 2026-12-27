// WHAT A CHANGE TO A NEWER SPELL IS FOR, ON ITS ROW (src/shared/spellSwapGain.ts). The owner, 2026-12-27: "malosi is
// suggesting to be replaced (apparently with malo) which has no benefit that i can see really". On the shipped data.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { liftUnlockEra } from '../src/shared/spellEra'
import { NEWER_SPELL, swapGainWords } from '../src/shared/spellSwapGain'

const REAL = liftUnlockEra(buildLevelUnlocks(), 'kunark')
const spell = (name: string) => REAL.spells.find((s) => s.name === name)

test('Malosi to Malosini: the same 60 off, so the row says the cast and the time it lasts', () => {
  assert.equal(swapGainWords(spell('Malosi'), spell('Malosini'), 60), 'casts in 3 s, not 5; lasts 20.5 min, not 11')
})

test('Malosi to Malo would be less off each resist, and the words say so', () => {
  assert.match(swapGainWords(spell('Malosi'), spell('Malo'), 60), /^Poison resist 60 to 45; Magic resist 60 to 45; Fire resist 60 to 45; 1 more/)
})

test('Spirit of Bih`Li to Spirit of Scale: more run speed, no Attack, and it lasts twice as long', () => {
  assert.equal(swapGainWords(spell('Spirit of Bih`Li'), spell('Spirit of Scale'), 55), 'Run speed 55 to 70%; no ATK; lasts 72 min, not 36')
})

test('a stat the newer spell adds is named', () => {
  assert.match(swapGainWords(spell('Spirit of Wolf'), spell('Spirit of Bih`Li'), 50), /adds ATK 15/)
})

test('a heal or a nuke keeps "newer spell": its amount is a cast\'s size, which the tables rank', () => {
  assert.equal(swapGainWords(spell('Minor Healing'), spell('Healing Light'), 50), NEWER_SPELL)
  assert.equal(swapGainWords(spell('Frost Strike'), spell('Ice Strike'), 60), NEWER_SPELL)
})

test('nothing stated differs, or a spell is not in the data: "newer spell"', () => {
  assert.equal(swapGainWords(spell('Malosi'), spell('Malosi'), 60), NEWER_SPELL)
  assert.equal(swapGainWords(undefined, spell('Malosi'), 60), NEWER_SPELL)
})

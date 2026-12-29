// A NEWER SPELL REPLACES AN OLDER ONE ONLY WHEN IT IS WORTH AS MUCH AS A WHOLE (src/shared/spellWholeWorth.ts,
// applied by spellRungs.supersededKeys). The owner, 2026-12-27: "why isn't spirit of bih'li recommended since it has
// offence, and runspeed is really low on the importance list", "Charisma is useless honestly i feel personally", and
// "malosi is suggesting to be replaced (apparently with malo) which has no benefit that i can see really".
//
// Read on the shipped spell data at today's era, so the spells named are the game's own.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { liftUnlockEra } from '../src/shared/spellEra'
import { spellLineReference } from '../src/shared/spellLineRef'
import { DEFAULT_STAT_WEIGHTS, buffWeights } from '../src/shared/spellLoadout'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'
import { wholeWorth } from '../src/shared/spellWholeWorth'

const REAL = liftUnlockEra(buildLevelUnlocks(), 'kunark')
const MSW: ClassAbbr[] = ['MNK', 'SHM', 'WAR']
const spell = (name: string) => {
  const s = REAL.spells.find((x) => x.name === name)
  assert.ok(s, `${name} is in the data`)
  return s
}
const listed = (classes: ClassAbbr[], level: number): Set<string> => new Set(spellLineReference(REAL.spells, classes, level).groups.flatMap((g) => g.picks.map((p) => p.name)))
const gems = (classes: ClassAbbr[], level: number, kind: 'buff' | 'damage', moteDown = false): string[] => suggestSpellSet(REAL, classes, level, { kind, moteDown }).gems.map((g) => g.name)

test('Charisma counts for a Bard or an Enchanter only', () => {
  assert.equal(buffWeights(MSW).CHA, 0)
  assert.equal(buffWeights(['SHM']).CHA, 0)
  assert.ok((buffWeights(['ENC']).CHA ?? 0) > 0)
  assert.ok((buffWeights(['BRD', 'WAR']).CHA ?? 0) > 0)
  assert.equal(buffWeights([]), DEFAULT_STAT_WEIGHTS, 'no class known: the table as it is')
})

test('run speed ranks low: Spirit of Wolf is worth less than a resist buff', () => {
  assert.ok((wholeWorth(spell('Spirit of Wolf'), MSW, 50) ?? 0) < (wholeWorth(spell('Resist Magic'), MSW, 50) ?? 0))
})

test('Unfailing Reverence (CHA only) takes no gem of a Monk / Shaman / Warrior, and is left out with the reason', () => {
  const s = suggestSpellSet(REAL, MSW, 60, { kind: 'buff' })
  assert.ok(!s.gems.some((g) => g.name === 'Unfailing Reverence'))
  assert.ok(!s.gems.some((g) => /^CHA \+\d+$/.test(g.why)), 'no gem that gives Charisma alone')
  const left = s.buffs?.left.find((r) => r.name === 'Unfailing Reverence')
  assert.match(left?.reason ?? '', /no use to your classes/)
  const enc = suggestSpellSet(REAL, ['ENC', 'SHM'], 60, { kind: 'buff' })
  assert.ok(!enc.buffs?.left.some((r) => /no use to your classes/.test(r.reason ?? '')), 'with an Enchanter, Charisma counts')
})

test('Spirit of Bih`Li keeps its gem from Spirit of Scale for a melee: Scale drops the Attack', () => {
  assert.ok((wholeWorth(spell('Spirit of Bih`Li'), MSW, 55) ?? 0) > (wholeWorth(spell('Spirit of Scale'), MSW, 55) ?? 0))
  const at55 = listed(MSW, 55)
  assert.ok(at55.has('Spirit of Bih`Li') && at55.has('Spirit of Scale'), 'both are listed: neither replaces the other')
  const buffs = gems(MSW, 55, 'buff')
  assert.ok(buffs.includes('Spirit of Bih`Li'), buffs.join(', '))
  assert.ok(!buffs.includes('Spirit of Scale'))
})

test('a newer spell that is more of the same still replaces: Spirit of Wolf goes once Bih`Li is castable', () => {
  assert.ok(!listed(MSW, 55).has('Spirit of Wolf'))
})

test('Malo (45 off four resists) does not replace Malosini (60 off the same); Malosini replaces Malosi', () => {
  assert.equal(wholeWorth(spell('Malosini'), ['SHM'], 60), 240)
  assert.equal(wholeWorth(spell('Malo'), ['SHM'], 60), 180)
  const at60 = listed(['SHM'], 60)
  assert.ok(at60.has('Malosini') && at60.has('Malo'), 'both listed')
  assert.ok(!at60.has('Malosi'), 'Malosini does all Malosi does, so Malosi is replaced')
  const combat = gems(['SHM'], 60, 'damage')
  assert.ok(combat.includes('Malosini') && !combat.includes('Malo'), combat.join(', '))
})

test('the owner\'s case: at 55 with "Mote up higher spells" the malo gem is not Malo', () => {
  const combat = gems(MSW, 55, 'damage', true)
  assert.ok(!combat.includes('Malo'), combat.join(', '))
  assert.ok(combat.includes('Malosini') || combat.includes('Malosi'))
})

test('kinds with no worth to read keep the line\'s order: a newer nuke replaces the older one', () => {
  assert.equal(wholeWorth(spell('Ice Strike'), ['SHM'], 60), undefined)
})

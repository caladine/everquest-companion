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

// A BUFF THAT BREAKS ON THE FIRST ATTACK OR CAST (fork #64): "for shm it was recommended a spirit of the wolf line that
// drops on combat". The game's own words for Scale of Wolf: "Any attack, or spell cast by your target will break the
// enchantment."

test('fragile is read off the page, for Scale of Wolf and Spirit of Scale only', () => {
  assert.deepEqual(REAL.spells.filter((s) => s.fragile === true).map((s) => s.name).sort(), ['Scale of Wolf', 'Spirit of Scale'])
  assert.equal(wholeWorth(spell('Scale of Wolf'), ['SHM'], 30), 0)
})

test('Scale of Wolf does not replace Spirit of Wolf: both are listed, and Spirit of Bih`Li still replaces both', () => {
  for (const [cls, level] of [['SHM', 22], ['SHM', 35], ['DRU', 26], ['DRU', 34]] as const) {
    const at = listed([cls], level)
    assert.ok(at.has('Spirit of Wolf') && at.has('Scale of Wolf'), `${cls} ${String(level)}`)
  }
  const at36 = listed(['SHM'], 36)
  assert.ok(at36.has('Spirit of Bih`Li') && !at36.has('Spirit of Wolf') && !at36.has('Scale of Wolf'))
})

test('Spirit of Cheetah (48 seconds) is no version of Spirit of Wolf for a shaman, as for a druid', () => {
  assert.ok(!(spell('Spirit of Cheetah').replaces ?? []).some((r) => r.name === 'Spirit of Wolf'))
  assert.ok(listed(['SHM'], 21).has('Spirit of Wolf'))
})

test('the suggested Buffs give Spirit of Wolf, never a run speed buff that breaks, and say why it is left out', () => {
  for (const classes of [['SHM'], ['SHM', 'WAR'], MSW] as ClassAbbr[][]) {
    for (const level of [21, 22, 26, 30, 35]) {
      const buffs = gems(classes, level, 'buff')
      assert.ok(buffs.includes('Spirit of Wolf'), `${classes.join('/')} ${String(level)}: ${buffs.join(', ')}`)
    }
  }
  for (const cls of ['SHM', 'DRU'] as const) {
    for (let level = 20; level <= 60; level++) {
      for (const moteDown of [false, true]) {
        const buffs = gems([cls], level, 'buff', moteDown)
        assert.ok(!buffs.includes('Scale of Wolf') && !buffs.includes('Spirit of Scale'), `${cls} ${String(level)}: ${buffs.join(', ')}`)
      }
    }
  }
  const left = suggestSpellSet(REAL, ['SHM'], 30, { kind: 'buff' }).buffs?.left.find((r) => r.name === 'Scale of Wolf')
  assert.equal(left?.reason, 'breaks when you attack or cast')
})

test('a group-mate\'s run speed on you is Spirit of Wolf too', () => {
  const s = suggestSpellSet(REAL, ['WAR'], 30, { kind: 'buff', party: [{ name: 'Mate', classes: ['SHM'] }] })
  const names = s.buffs?.group.flatMap((g) => g.gems.map((x) => x.name)) ?? []
  assert.ok(names.includes('Spirit of Wolf') && !names.includes('Scale of Wolf'), names.join(', '))
})

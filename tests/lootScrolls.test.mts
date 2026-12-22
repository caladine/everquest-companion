// shared/lootScrolls.ts (plan W9): a loot list's spell scrolls, out of the list, yours first by your level, then the
// others by the lowest level any class learns them.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scrollLevelText, scrollOtherLevels, scrollSummary, spellLevelIndex, splitSpellScrolls } from '../src/shared/lootScrolls'

const levelsOf = spellLevelIndex([
  { name: 'Lightning Bolt', at: [{ cls: 'WIZ', level: 24 }] },
  { name: 'Gate', at: [{ cls: 'WIZ', level: 4 }, { cls: 'CLR', level: 4 }, { cls: 'DRU', level: 4 }] },
  { name: "Selo's Accelerando", at: [{ cls: 'BRD', level: 5 }] },
  { name: 'Complete Heal', at: [{ cls: 'CLR', level: 39 }] },
  { name: 'Courage', at: [{ cls: 'CLR', level: 1 }, { cls: 'PAL', level: 9 }] }
])

const drops = ['Rusty Dagger', 'Spell: Lightning Bolt', 'Spell: Complete Heal', 'Song: Selos Accelerando', 'Spell: Courage', 'Spell: Unknown Thing', 'Bone Chips', 'Spell: Gate']

test('the scrolls leave the list; the rest keep their order', () => {
  const s = splitSpellScrolls(drops, (d) => d, levelsOf, ['PAL'])
  assert.deepEqual(s.rest, ['Rusty Dagger', 'Bone Chips'])
  assert.equal(s.mine.length + s.others.length, 6)
})

test('yours first, by your own lowest level; then the others by the lowest level of any class', () => {
  const s = splitSpellScrolls(drops, (d) => d, levelsOf, ['PAL', 'WIZ'])
  assert.deepEqual(
    s.mine.map((m) => [m.row, scrollLevelText(m.at)]),
    [
      ['Spell: Gate', 'WIZ 4'],
      ['Spell: Courage', 'PAL 9'],
      ['Spell: Lightning Bolt', 'WIZ 24']
    ]
  )
  assert.deepEqual(
    s.others.map((m) => [m.row, scrollLevelText(m.at)]),
    [
      ['Song: Selos Accelerando', 'BRD 5'],
      ['Spell: Complete Heal', 'CLR 39'],
      ['Spell: Unknown Thing', '?']
    ]
  )
})

test('the spell names match the way the app folds them (apostrophes, case)', () => {
  assert.deepEqual(levelsOf("selo's accelerando"), [{ cls: 'BRD', level: 5 }])
})

test('the closed line: how many for you and their levels; nothing claimed when your classes are not known', () => {
  assert.equal(scrollSummary(splitSpellScrolls(drops, (d) => d, levelsOf, ['PAL', 'WIZ'])), '3 for you, levels 4 to 24')
  assert.equal(scrollSummary(splitSpellScrolls(drops, (d) => d, levelsOf, ['BRD'])), '1 for you, level 5')
  assert.equal(scrollSummary(splitSpellScrolls(drops, (d) => d, levelsOf, ['WAR'])), 'none for your classes')
  assert.equal(scrollSummary(splitSpellScrolls(drops, (d) => d, levelsOf, []), false), '')
})

test('the hover names the classes the row is not ordered by', () => {
  const s = splitSpellScrolls(['Spell: Gate'], (d) => d, levelsOf, ['CLR'])
  assert.equal(scrollOtherLevels(s.mine[0]), 'Also WIZ 4, DRU 4')
  assert.equal(scrollOtherLevels(splitSpellScrolls(['Spell: Lightning Bolt'], (d) => d, levelsOf, ['WIZ']).mine[0]), '')
})

// THE PLAYER'S OWN PICKS IN A SUGGESTED SET (src/shared/spellSetOverrides.ts, laid over in
// src/shared/spellSetSuggest.ts; fork #57, SatoriGaming: "Allow you to override a suggested spell for
// that suggested spell set (i.e. Combat, not globally all spell sets)").
//
// THE CLAIM UNDER TEST: a pick takes one gem of one kind and nothing else moves; with no pick the
// suggestion is what it was; a pick that cannot stand is said, not dropped; and a picked buff that does
// not stack with the set says with what, by the solve's own rules.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import {
  contestText,
  ignoredPickText,
  overrideMarks,
  overridesFromMarks,
  pickChoices,
  withPick,
  withoutPick,
  type SpellSetOverrides
} from '../src/shared/spellSetOverrides'
import { SUGGEST_PANE_KINDS, suggestSpellSet, suggestedSetText, type SuggestedSet } from '../src/shared/spellSetSuggest'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'

const REAL = liftedUnlocks(buildLevelUnlocks())
const MNS = ['MNK', 'NEC', 'SHM'] as never
const names = (s: SuggestedSet): string[] => s.gems.map((g) => g.name)
const pick = (kind: 'buff' | 'permanent' | 'heal' | 'damage' | 'pet', out: string, spell: string): SpellSetOverrides => withPick({}, kind, out, spell)

test('with no picks every kind is what it was, field for field', () => {
  for (const { kind } of SUGGEST_PANE_KINDS) {
    const plain = suggestSpellSet(REAL, MNS, 60, { kind })
    assert.deepEqual(suggestSpellSet(REAL, MNS, 60, { kind, overrides: {} }), plain, kind)
    // A pick for another kind changes nothing here.
    const elsewhere = kind === 'heal' ? pick('damage', 'Ice Strike', 'Servant of Bones') : pick('heal', "Kragg's Salve", 'Servant of Bones')
    assert.deepEqual(suggestSpellSet(REAL, MNS, 60, { kind, overrides: elsewhere }), plain, kind)
  }
})

test('a pick takes the one gem, in its place, and the rest of the set does not move', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'damage' })
  const at = names(plain).indexOf('Emissary of Thule')
  assert.ok(at >= 0)
  const ranks: ObservedSpellRanksSnap = { 'spirit of the howler': { key: 'spirit of the howler', name: 'Spirit of the Howler', rank: 7, merges: 0, firstAt: 0, lastAt: 0 } }
  const mine = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', ranks, overrides: pick('damage', 'Emissary of Thule', 'Spirit of the Howler') })
  assert.deepEqual(names(mine), names(plain).with(at, 'Spirit of the Howler'))
  const g = mine.gems[at]
  assert.equal(g.pickedOver, 'Emissary of Thule')
  assert.equal(g.why, 'Pet summon, rank VII seen')
  assert.equal(g.level, 55)
  assert.equal(mine.ignored, undefined)
  assert.match(suggestedSetText(mine, MNS, 60), /Spirit of the Howler \(rank VII\) .*\(your pick for Emissary of Thule\)/)
})

test('a picked cast spell carries its figures, read as the suggested ones are', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'damage' })
  const choice = pickChoices(REAL.spells, { classes: MNS, level: 60 }, plain.gems[0].name, names(plain)).find((c) => c.same && !c.inSet)
  assert.ok(choice)
  const mine = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', overrides: pick('damage', plain.gems[0].name, choice.name) })
  assert.equal(mine.gems[0].name, choice.name)
  assert.ok((mine.gems[0].figures?.amount ?? 0) > 0)
})

test('a pick that cannot stand is named with its reason and the set is the suggestion', () => {
  const plain = suggestSpellSet(REAL, MNS, 55, { kind: 'damage' })
  const why = (o: SpellSetOverrides, classes = MNS): string[] => {
    const s = suggestSpellSet(REAL, classes, 55, { kind: 'damage', overrides: o })
    assert.deepEqual(names(s), names(suggestSpellSet(REAL, classes, 55, { kind: 'damage' })))
    return (s.ignored ?? []).map(ignoredPickText)
  }
  const pet = plain.gems.find((g) => g.why === 'Pet')?.name ?? ''
  assert.deepEqual(why(pick('damage', pet, 'Emissary of Thule')), [`Your pick Emissary of Thule (for ${pet}) is not used: needs level 59.`])
  assert.deepEqual(why(pick('damage', pet, 'Emissary of Thule'), ['MNK', 'SHM', 'WAR'] as never), [
    `Your pick Emissary of Thule (for ${pet}) is not used: none of these classes casts it.`
  ])
  assert.deepEqual(why(pick('damage', pet, 'No Such Spell')), [`Your pick no such spell (for ${pet}) is not used: the app does not know this spell.`])
  assert.deepEqual(why(pick('damage', 'Lifetap', 'Gate')), ['Your pick Gate (for Lifetap) is not used: Lifetap is not suggested now.'])
  assert.deepEqual(why(pick('damage', pet, names(plain)[0])), [`Your pick ${names(plain)[0]} (for ${pet}) is not used: it is in the set already.`])
})

test('the picks are per kind, undo takes one away, and they survive the store (lowercase marks)', () => {
  let o = withPick({}, 'damage', 'Spirit of the Howler', 'Emissary of Thule')
  o = withPick(o, 'buff', 'Talisman of Altuna', 'Conjuration: Air')
  o = withPick(o, 'damage', 'Spirit of the Howler', 'Servant of Bones')
  assert.deepEqual(overrideMarks(o), ['buff>talisman of altuna>conjuration: air', 'damage>spirit of the howler>servant of bones'])
  assert.deepEqual(overrideMarks(overridesFromMarks([...overrideMarks(o), 'nonsense', 'damage>x', 'other>a>b', 'heal>>b'])), overrideMarks(o))
  assert.deepEqual(overrideMarks(withoutPick(o, 'damage', 'Spirit of the Howler')), ['buff>talisman of altuna>conjuration: air'])
  assert.deepEqual(overrideMarks(withPick(o, 'damage', 'Spirit of the Howler', 'Spirit of the Howler')), ['buff>talisman of altuna>conjuration: air'], 'the suggested spell back is no pick')
})

// ---- buffs --------------------------------------------------------------------------------------

const row = (name: string, grants: UnlockSpell['grants'], over: Partial<UnlockSpell> = {}): UnlockSpell =>
  ({ name, at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', durationMs: 3_600_000, spellType: 'Beneficial', targetType: 'Single', grants, ...over }) as UnlockSpell
const stat = (key: string, amount: number): NonNullable<UnlockSpell['grants']>[number] => ({ key, amount, percent: false, line: `Increase ${key} by ${String(amount)}` }) as never
const data = (spells: UnlockSpell[]): typeof REAL => ({ ...REAL, spells })
const BUFFS = data([
  row('Big Strength', [stat('STR', 40)]),
  row('Small Strength', [stat('STR', 20), stat('AC', 5)]),
  row('Agility', [stat('AGI', 30)]),
  row('Seeing', [], { upgradeCategory: 'buff' })
])
const SHM = ['SHM'] as never

test('a picked buff that shares a stat with another gem says so; the guess leaves both in the totals', () => {
  assert.deepEqual(names(suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff' })), ['Big Strength', 'Agility'])
  const s = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Small Strength') })
  assert.deepEqual(names(s), ['Big Strength', 'Small Strength'])
  assert.deepEqual(s.gems[1].contests, [{ name: 'Big Strength', certainty: 'flagged' }])
  assert.equal(contestText(s.gems[1]), 'May not stack with Big Strength: they give the same stat.')
  assert.ok(!s.buffs?.left.some((r) => r.name === 'Small Strength'), 'a picked buff is not left out')
  assert.deepEqual(s.buffs?.totals.points.map((r) => [r.key, r.amount]).sort(), [['AC', 5], ['STR', 60]])
  // In place of the one it contests, nothing is left to contest.
  const over = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Big Strength', 'Small Strength') })
  assert.equal(contestText(over.gems[0]), '')
})

test('an exact verdict leaves the beaten buff out of the totals', () => {
  // Two weapon-proc buffs of one line: one stands, by the solve's own rule.
  const procs = data([
    row('New Proc', [stat('AC', 9)], { proc: true, line: 'Procs', at: [{ cls: 'SHM', level: 15 }] }),
    row('Old Proc', [stat('AC', 4)], { proc: true, line: 'Procs' }),
    row('Agility', [stat('AGI', 30)])
  ])
  const s = suggestSpellSet(procs, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Old Proc') })
  const old = s.gems.find((g) => g.name === 'Old Proc')
  assert.equal(contestText(old ?? {}), 'Does not stack with New Proc, which the totals leave out.')
  assert.deepEqual(s.buffs?.totals.points.map((r) => [r.key, r.amount]), [['AC', 4]])
})

test('a pick on Permanent is judged against the Buffs set, its own picks included', () => {
  const both = data([...BUFFS.spells, row('Coat', [stat('INT', 9)], { permanent: true, durationMs: undefined }), row('Forever Strong', [stat('STR', 5)], { permanent: true, durationMs: undefined })])
  const o = pick('permanent', 'Coat', 'Forever Strong')
  const on = (x: SpellSetOverrides): string => contestText(suggestSpellSet(both, SHM, 20, { kind: 'permanent', overrides: x }).gems[0])
  assert.equal(on(o), 'May not stack with Big Strength: they give the same stat.')
  assert.equal(on(withPick(o, 'buff', 'Big Strength', 'Seeing')), '', 'the Buffs pick took the contested one away')
})

test('a spell the app reads no stats from says it cannot tell', () => {
  const s = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Seeing') })
  assert.equal(contestText(s.gems[1]), 'The app cannot tell what this stacks with; it is not in the totals.')
})

test('the choices: the same job first, newest first, castable now, the set marked', () => {
  const set = names(suggestSpellSet(REAL, MNS, 60, { kind: 'damage' }))
  const list = pickChoices(REAL.spells, { classes: MNS, level: 60 }, 'Emissary of Thule', set)
  assert.equal(list[0].name, 'Emissary of Thule')
  assert.equal(list[0].inSet, true)
  const firstOther = list.findIndex((c) => !c.same)
  assert.ok(firstOther > 5 && list.slice(firstOther).every((c) => !c.same))
  assert.ok(list.every((c) => c.level <= 60))
  assert.ok(list.some((c) => c.name === 'Spirit of the Howler' && c.same && !c.inSet))
  assert.equal(new Set(list.map((c) => c.name)).size, list.length)
})

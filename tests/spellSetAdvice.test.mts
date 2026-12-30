// WHAT TO DO ABOUT A SUGGESTED SET (src/shared/spellSetAdvice.ts; fork #57, SatoriGaming: "Make a
// recommendation on which spells to put your motes into. (Include which spells are missing or need
// scribed)", "Specify which 56+ spells need to have motes to bring them down to 55, and to what level").
//
// THE CLAIM UNDER TEST: only an export turns "not seen" into "not in your exported spellbook"; the next
// rank's gain is the Spell upgrades tab's own figure; a buff is read on its biggest point stat at the
// measured rate; what no rank is measured to move says so and gets no number; every rank left is listed
// with its cost, the raid one apart; motes are never advised on a spell the player is proved to lack.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import { spellMaxRankNow } from '../src/shared/eraScope'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { adviseSet, missingLabel, motesSplit, nextMotesLabel, unseenTag, unseenWords } from '../src/shared/spellSetAdvice'
import { knownSpells, suggestSpellSet } from '../src/shared/spellSetSuggest'
import { buildUpgradePlan } from '../src/shared/spellUpgradePlan'
import { spellbookOwnedKeys } from '../src/shared/spellbookOwnership'

const REAL = liftedUnlocks(buildLevelUnlocks())
const MNS = ['MNK', 'NEC', 'SHM'] as never
const held = (rows: Record<string, number>): ObservedSpellRanksSnap =>
  Object.fromEntries(Object.entries(rows).map(([name, rank]) => [name.toLowerCase(), { key: name.toLowerCase(), name, rank, merges: 0, firstAt: 0, lastAt: 0 }]))
const gem = (name: string, over: { seen?: boolean } = {}): { name: string; seen?: boolean } => ({ name, ...over })

test('the next rank of a damage spell is the Spell upgrades tab\'s own figure at the level it is gained, best gain per mote point first', () => {
  const ranks = held({ 'Ice Strike': 6, 'Bane of Nife': 2 })
  const plan = buildUpgradePlan(REAL.spells, ranks, MNS)
  const at = (level: number, name: string): ReturnType<typeof adviseSet> => adviseSet([gem(name)], { spells: REAL.spells, level, ranks })
  const a = { next: [...at(56, 'Bane of Nife').next, ...at(54, 'Ice Strike').next] }
  assert.deepEqual(
    a.next.map((n) => [n.name, n.rank, n.next.rank, n.next.motes, n.from, n.next.value, n.next.gain, n.perMote]),
    plan.next.map((c) => [c.name, c.rank, c.nextTier, c.motes, c.from, c.to, c.gainFraction, c.perMote])
  )
  assert.equal(a.next[0].name, 'Bane of Nife', 'the cheap rank first')
  assert.ok(a.next.every((n) => n.rankSeen))
})

test('the figures are read at the level the set is for, as its gems are', () => {
  const set = suggestSpellSet(REAL, ['CLR'] as never, 50, { kind: 'heal' })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 50, ranks: null })
  for (const n of a.next) assert.equal(n.from, set.gems.find((g) => g.name === n.name)?.figures?.amount, n.name)
  assert.deepEqual(a.next.map((n) => n.perMote), a.next.map((n) => n.perMote).sort((x, y) => y - x))
})

test('every rank left is listed with its cost, the raid one apart, and no rank is called the last worth buying', () => {
  const a = adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: held({ 'Ice Strike': 7 }) })
  assert.deepEqual(a.next[0].rungs.map((r) => [r.rank, r.motes, r.raid === true]), [[8, 128, false], [9, 256, false], [10, 512, false], [11, 0, true]])
  assert.ok(a.next[0].rungs.every((r) => r.gain > 0))
})

test('a buff is read on its biggest point stat, 3% a rank; a percent alone has no measured gain', () => {
  const stat = (key: string, amount: number, percent = false): unknown => ({ key, amount, percent, line: '' })
  const buff = (name: string, grants: unknown[]): UnlockSpell => ({ name, at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', mana: 50, castTimeMs: 3000, grants }) as UnlockSpell
  const spells = [buff('Strong', [stat('AC', 10), stat('STR', 100)]), buff('Quick', [stat('HASTE', 40, true)])]
  const a = adviseSet([gem('Quick'), gem('Strong')], { spells, level: 50, ranks: null })
  assert.deepEqual([a.next[0].name, a.next[0].measure, a.next[0].from, a.next[0].next.value, a.next[0].rankSeen], ['Strong', 'STR', 100, 103, false])
  assert.deepEqual(a.flat, [{ name: 'Quick', words: 'No measured gain in its numbers. It costs less mana and casts faster.' }])
})

test('a slow is not credited with the disease counters a cure removes', () => {
  const a = adviseSet([gem('Tigir`s Insects')], { spells: REAL.spells, level: 60, ranks: null })
  assert.deepEqual(a.next, [])
  assert.match(a.flat[0].words, /^No measured gain in its numbers\. It lasts longer/)
})

test('a pet has no measured gain, and no number is made up for it', () => {
  const a = adviseSet([gem('Emissary of Thule')], { spells: REAL.spells, level: 60, ranks: null })
  assert.deepEqual(a.next, [])
  assert.deepEqual(a.flat, [{ name: 'Emissary of Thule', words: 'No measured gain for a pet. It costs less mana and casts faster.' }])
  assert.equal(nextMotesLabel(a, false), 'Next motes: no measured gain')
})

test('a spell motes take no further says its rank', () => {
  const at = (rank: number): string => adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: held({ 'Ice Strike': rank }) }).flat[0].words
  assert.equal(at(10), 'At rank X: motes take it no further.')
  assert.equal(at(spellMaxRankNow()), 'At rank XI, the top.')
})

test('not seen is not "missing": only an exported spellbook changes the words, and the book counts as having it', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: knownSpells({ scribed: ['Bane of Nife'] }) })
  const a = adviseSet(plain.gems, { spells: REAL.spells, level: 60, ranks: null })
  assert.ok(a.unseen.length === plain.gems.length - 1 && !a.unseen.includes('Bane of Nife'))
  assert.equal(missingLabel(a, false), `${String(a.unseen.length)} not seen`)
  assert.equal(missingLabel(a, true), `${String(a.unseen.length)} missing`)
  assert.equal(missingLabel({ unseen: [], blind: false }, true), null, 'nothing to say')
  assert.deepEqual([unseenTag(false), unseenTag(true)], ['not seen', 'missing'])
  assert.equal(unseenWords(true), 'Missing from your exported spellbook')
  const book = spellbookOwnedKeys({ names: ['Bane of Nife', 'Celerity'] })
  const withBook = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: knownSpells({ book }) })
  assert.ok(!adviseSet(withBook.gems, { spells: REAL.spells, level: 60, ranks: null }).unseen.includes('Celerity'))
  assert.deepEqual(withBook.gems.map((g) => g.name), plain.gems.map((g) => g.name), 'evidence moves the marks, never the picks')
})

test('knowing nothing of the player is said as that, not as fourteen missing spells', () => {
  const set = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: null })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 60, ranks: null })
  assert.equal(a.blind, true)
  assert.equal(missingLabel(a, false), 'Missing: not known yet')
  assert.deepEqual(a.unseen, [])
})

test('a gem above the level names the rank it needs, and its next motes count from the rank held', () => {
  const ranks = held({ 'Emissary of Thule': 2 })
  const set = suggestSpellSet(REAL, MNS, 55, { kind: 'pet', moteDown: true, ranks })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 55, ranks })
  const pet = a.needs.find((n) => n.name === 'Emissary of Thule')
  assert.deepEqual(pet?.need, { rank: 8, level: 55, motes: 252, from: 2 })
  const combat = suggestSpellSet(REAL, MNS, 55, { kind: 'damage', moteDown: true, ranks })
  const c = adviseSet(combat.gems, { spells: REAL.spells, level: 55, ranks })
  assert.match(nextMotesLabel(c, false), /^Next motes: \S.* \+\d+\.\d%$/)
  for (const n of [...a.next, ...c.next]) assert.equal(n.rank, 0, `${n.name}: the rank it must reach is not one it has`)
})

test('an exported spellbook: the summary names the best spell the player has, and the missing ones wait in their own group', () => {
  const advise = (gems: ReturnType<typeof gem>[]): ReturnType<typeof adviseSet> => adviseSet(gems, { spells: REAL.spells, level: 60, ranks: held({ 'Torrent of Poison': 3 }) })
  const missing = gem('Ice Strike', { seen: false })
  const a = advise([missing, gem('Emissary of Thule', { seen: false }), gem('Torrent of Poison', { seen: true }), gem('Alacrity', { seen: true })])
  assert.equal(a.next[0].name, 'Ice Strike', 'the best per point is the one not held')
  assert.match(nextMotesLabel(a, true), /^Next motes: Torrent of Poison \+\d+\.\d%$/)
  const { now, later } = motesSplit(a, true)
  assert.deepEqual([now.next.map((g) => g.name), now.flat.map((f) => f.name)], [['Torrent of Poison'], ['Alacrity']])
  assert.deepEqual([later.next.map((g) => g.name), later.flat.map((f) => f.name)], [['Ice Strike'], ['Emissary of Thule']])
  // Nothing the player has gains: said as that, and no missing spell is named.
  assert.equal(nextMotesLabel(advise([missing, gem('Alacrity', { seen: true })]), true), 'Next motes: no measured gain on the spells you have')
  assert.equal(nextMotesLabel(advise([gem('Alacrity', { seen: true })]), true), 'Next motes: no measured gain')
})

test('with no export the ranking keeps every spell; the summary prefers one seen, and marks one that is not', () => {
  const advise = (seen: boolean | undefined): ReturnType<typeof adviseSet> =>
    adviseSet([gem('Ice Strike', { seen: false }), gem('Torrent of Poison', seen === undefined ? {} : { seen })], { spells: REAL.spells, level: 60, ranks: held({ 'Torrent of Poison': 3 }) })
  const a = advise(true)
  const { now, later } = motesSplit(a, false)
  assert.deepEqual(now.next.map((g) => [g.name, g.unseen]), [['Ice Strike', true], ['Torrent of Poison', undefined]])
  assert.deepEqual(later, { next: [], flat: [] })
  assert.match(nextMotesLabel(a, false), /^Next motes: Torrent of Poison \+\d+\.\d%$/)
  assert.match(nextMotesLabel(advise(false), false), /^Next motes: Ice Strike \+\d+\.\d% \(not seen\)$/)
  // Nothing known of the player's spells: nothing is marked.
  const blind = adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: null })
  assert.match(nextMotesLabel(blind, false), /^Next motes: Ice Strike \+\d+\.\d%$/)
})

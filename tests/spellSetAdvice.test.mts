// WHAT TO DO ABOUT A SUGGESTED SET (src/shared/spellSetAdvice.ts; fork #57, SatoriGaming: "Make a
// recommendation on which spells to put your motes into. (Include which spells are missing or need
// scribed)", "Specify which 56+ spells need to have motes to bring them down to 55, and to what level").
//
// THE CLAIM UNDER TEST: only an export turns "not seen" into "not in your exported spellbook"; the next
// rank's figure is the Spell upgrades tab's own, and its gain is said in real numbers; damage, healing, buffs and
// debuffs are never ranked against each other; a stat another gem takes away is no gain; what no rank is measured to move says so and gets no number; every rank left is listed
// with its cost, the raid one apart; motes are never advised on a spell the player is proved to lack.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import { spellMaxRankNow } from '../src/shared/eraScope'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { adviseSet, gainsByKind, kindsOf, missingLabel, motesSplit, nextGainText, nextMotesLabel, unseenTag, unseenWords } from '../src/shared/spellSetAdvice'
import { knownSpells, suggestSpellSet } from '../src/shared/spellSetSuggest'
import { buildUpgradePlan } from '../src/shared/spellUpgradePlan'
import { spellbookOwnedKeys } from '../src/shared/spellbookOwnership'

const REAL = liftedUnlocks(buildLevelUnlocks())
const MNS = ['MNK', 'NEC', 'SHM'] as never
const held = (rows: Record<string, number>): ObservedSpellRanksSnap =>
  Object.fromEntries(Object.entries(rows).map(([name, rank]) => [name.toLowerCase(), { key: name.toLowerCase(), name, rank, merges: 0, firstAt: 0, lastAt: 0 }]))
const gem = (name: string, over: { seen?: boolean } = {}): { name: string; seen?: boolean } => ({ name, ...over })

test('the next rank of a damage spell is the Spell upgrades tab\'s own figure at the level it is gained, the most damage for its cost first', () => {
  const ranks = held({ 'Ice Strike': 6, 'Bane of Nife': 2 })
  const plan = buildUpgradePlan(REAL.spells, ranks, MNS)
  const at = (level: number, name: string): ReturnType<typeof adviseSet> => adviseSet([gem(name)], { spells: REAL.spells, level, ranks, classes: MNS })
  const a = { next: [...at(56, 'Bane of Nife').next, ...at(54, 'Ice Strike').next] }
  assert.deepEqual(
    a.next.map((n) => [n.name, n.rank, n.next.rank, n.next.motes, n.from, n.next.value, n.next.gains]),
    plan.next.map((c) => [c.name, c.rank, c.nextTier, c.motes, c.from, c.to, [{ label: 'dmg', amount: c.to - c.from }]])
  )
  assert.equal(a.next[0].name, 'Bane of Nife', 'the cheap rank first')
  assert.ok(a.next.every((n) => n.rankSeen))
})

test('the figures are read at the level the set is for, as its gems are', () => {
  const set = suggestSpellSet(REAL, ['CLR'] as never, 50, { kind: 'heal' })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 50, ranks: null, classes: MNS })
  for (const n of a.next) assert.equal(n.from, set.gems.find((g) => g.name === n.name)?.figures?.amount, n.name)
  assert.deepEqual(a.next.map((n) => n.perMote), a.next.map((n) => n.perMote).sort((x, y) => y - x))
})

test('every rank left is listed with its cost, the raid one apart, and no rank is called the last worth buying', () => {
  const a = adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: held({ 'Ice Strike': 7 }), classes: MNS })
  assert.deepEqual(a.next[0].rungs.map((r) => [r.rank, r.motes, r.raid === true]), [[8, 128, false], [9, 256, false], [10, 512, false], [11, 0, true]])
  assert.ok(a.next[0].rungs.every((r) => r.gains[0].amount > 0))
})

test('a buff\'s figure is its weightiest point stat, 3% a rank, and its gain is every stat; a percent alone has no measured gain', () => {
  const stat = (key: string, amount: number, percent = false): unknown => ({ key, amount, percent, line: '' })
  const buff = (name: string, grants: unknown[]): UnlockSpell => ({ name, at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', mana: 50, castTimeMs: 3000, grants }) as UnlockSpell
  const spells = [buff('Strong', [stat('AC', 10), stat('STR', 100)]), buff('Quick', [stat('HASTE', 40, true)])]
  const a = adviseSet([gem('Quick'), gem('Strong')], { spells, level: 50, ranks: null, classes: MNS })
  assert.deepEqual([a.next[0].name, a.next[0].measure, a.next[0].from, a.next[0].next.value, a.next[0].rankSeen], ['Strong', 'STR', 100, 103, false])
  assert.equal(nextGainText(a.next[0]), '+3 STR')
  assert.deepEqual(a.next[0].rungs[1].gains, [{ label: 'STR', amount: 3 }, { label: 'AC', amount: 1 }], 'AC 10 moves at II, not at I')
  assert.deepEqual(a.flat, [{ name: 'Quick', words: 'No measured gain in its numbers. It costs less mana and casts faster.' }])
})

test('a slow is not credited with the disease counters a cure removes', () => {
  const a = adviseSet([gem('Tigir`s Insects')], { spells: REAL.spells, level: 60, ranks: null, classes: MNS })
  assert.deepEqual(a.next, [])
  assert.match(a.flat[0].words, /^No measured gain in its numbers\. It lasts longer/)
})

test('a pet has no measured gain, and no number is made up for it', () => {
  const a = adviseSet([gem('Emissary of Thule')], { spells: REAL.spells, level: 60, ranks: null, classes: MNS })
  assert.deepEqual(a.next, [])
  assert.deepEqual(a.flat, [{ name: 'Emissary of Thule', words: 'No measured gain for a pet. It costs less mana and casts faster.' }])
  assert.equal(nextMotesLabel(a, false), 'Next motes: no measured gain')
})

test('a spell motes take no further says its rank', () => {
  const at = (rank: number): string => adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: held({ 'Ice Strike': rank }), classes: MNS }).flat[0].words
  assert.equal(at(10), 'At rank X: motes take it no further.')
  assert.equal(at(spellMaxRankNow()), 'At rank XI, the top.')
})

test('not seen is not "missing": only an exported spellbook changes the words, and the book counts as having it', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: knownSpells({ scribed: ['Bane of Nife'] }) })
  const a = adviseSet(plain.gems, { spells: REAL.spells, level: 60, ranks: null, classes: MNS })
  assert.ok(a.unseen.length === plain.gems.length - 1 && !a.unseen.includes('Bane of Nife'))
  assert.equal(missingLabel(a, false), `${String(a.unseen.length)} not seen`)
  assert.equal(missingLabel(a, true), `${String(a.unseen.length)} missing`)
  assert.equal(missingLabel({ unseen: [], blind: false }, true), null, 'nothing to say')
  assert.deepEqual([unseenTag(false), unseenTag(true)], ['not seen', 'missing'])
  assert.equal(unseenWords(true), 'Missing from your exported spellbook')
  const book = spellbookOwnedKeys({ names: ['Bane of Nife', 'Celerity'] })
  const withBook = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: knownSpells({ book }) })
  assert.ok(!adviseSet(withBook.gems, { spells: REAL.spells, level: 60, ranks: null, classes: MNS }).unseen.includes('Celerity'))
  assert.deepEqual(withBook.gems.map((g) => g.name), plain.gems.map((g) => g.name), 'evidence moves the marks, never the picks')
})

test('knowing nothing of the player is said as that, not as fourteen missing spells', () => {
  const set = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', known: null })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 60, ranks: null, classes: MNS })
  assert.equal(a.blind, true)
  assert.equal(missingLabel(a, false), 'Missing: not known yet')
  assert.deepEqual(a.unseen, [])
})

test('a gem above the level names the rank it needs, and its next motes count from the rank held', () => {
  const ranks = held({ 'Emissary of Thule': 2 })
  const set = suggestSpellSet(REAL, MNS, 55, { kind: 'pet', moteDown: true, ranks })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 55, ranks, classes: MNS })
  const pet = a.needs.find((n) => n.name === 'Emissary of Thule')
  assert.deepEqual(pet?.need, { rank: 8, level: 55, motes: 252, from: 2 })
  const combat = suggestSpellSet(REAL, MNS, 55, { kind: 'damage', moteDown: true, ranks })
  const c = adviseSet(combat.gems, { spells: REAL.spells, level: 55, ranks, classes: MNS })
  assert.match(nextMotesLabel(c, false), /^Next motes for damage: \S.* \+\d+ dmg$/)
  for (const n of [...a.next, ...c.next]) assert.equal(n.rank, 0, `${n.name}: the rank it must reach is not one it has`)
})

test('an exported spellbook: the summary names the best spell the player has, and the missing ones wait in their own group', () => {
  const advise = (gems: ReturnType<typeof gem>[]): ReturnType<typeof adviseSet> => adviseSet(gems, { spells: REAL.spells, level: 60, ranks: held({ 'Torrent of Poison': 3 }), classes: MNS })
  const missing = gem('Ice Strike', { seen: false })
  const a = advise([missing, gem('Emissary of Thule', { seen: false }), gem('Torrent of Poison', { seen: true }), gem('Alacrity', { seen: true })])
  assert.equal(a.next[0].name, 'Ice Strike', 'the best per point is the one not held')
  assert.match(nextMotesLabel(a, true), /^Next motes: Torrent of Poison \+\d+ dmg$/)
  const { now, later } = motesSplit(a, true)
  assert.deepEqual([now.next.map((g) => g.name), now.flat.map((f) => f.name)], [['Torrent of Poison'], ['Alacrity']])
  assert.deepEqual([later.next.map((g) => g.name), later.flat.map((f) => f.name)], [['Ice Strike'], ['Emissary of Thule']])
  // Nothing the player has gains: said as that, and no missing spell is named.
  assert.equal(nextMotesLabel(advise([missing, gem('Alacrity', { seen: true })]), true), 'Next motes: no measured gain on the spells you have')
  assert.equal(nextMotesLabel(advise([gem('Alacrity', { seen: true })]), true), 'Next motes: no measured gain')
})

test('with no export the ranking keeps every spell; the summary prefers one seen, and marks one that is not', () => {
  const advise = (seen: boolean | undefined): ReturnType<typeof adviseSet> =>
    adviseSet([gem('Ice Strike', { seen: false }), gem('Torrent of Poison', seen === undefined ? {} : { seen })], { spells: REAL.spells, level: 60, ranks: held({ 'Torrent of Poison': 3 }), classes: MNS })
  const a = advise(true)
  const { now, later } = motesSplit(a, false)
  assert.deepEqual(now.next.map((g) => [g.name, g.unseen]), [['Ice Strike', true], ['Torrent of Poison', undefined]])
  assert.deepEqual(later, { next: [], flat: [] })
  assert.match(nextMotesLabel(a, false), /^Next motes: Torrent of Poison \+\d+ dmg$/)
  assert.match(nextMotesLabel(advise(false), false), /^Next motes: Ice Strike \+\d+ dmg \(not seen\)$/)
  // Nothing known of the player's spells: nothing is marked.
  const blind = adviseSet([gem('Ice Strike')], { spells: REAL.spells, level: 60, ranks: null, classes: MNS })
  assert.match(nextMotesLabel(blind, false), /^Next motes: Ice Strike \+\d+ dmg$/)
})

// ---- 2026-12-30, owner: "Inner fire adds so little, why is it recommended for upgrade first?" ----

const OWNER = ['WAR', 'SHM', 'MNK'] as never
const buffs = (names: string[], ranks: Record<string, number> = {}): ReturnType<typeof adviseSet> =>
  adviseSet(names.map((n) => gem(n)), { spells: REAL.spells, level: 55, ranks: held(ranks), classes: OWNER, kind: 'buff' })

test('the owner\'s Buffs at 55: Talisman of Kragg leads with its 11 HP, and Inner Fire with its 1 HP does not', () => {
  const a = buffs(['Inner Fire', 'Guardian', 'Dexterity', 'Riotous Health', 'Talisman of Kragg', 'Resist Magic'])
  assert.equal(nextMotesLabel(a, false), 'Next motes: Talisman of Kragg +11 HP')
  assert.deepEqual(a.next.map((n) => n.name), ['Talisman of Kragg', 'Riotous Health', 'Dexterity', 'Guardian', 'Resist Magic', 'Inner Fire'])
})

// By cost alone the complaint came back: the eighth rank costs 128 and a first rank 1, so three +1s stood over Kragg.
const MIXED = ['Resist Magic', 'Inner Fire', 'Guardian', 'Talisman of Kragg', 'Infusion of Spirit', 'Riotous Health']
const BIG = ['Talisman of Kragg', 'Infusion of Spirit', 'Riotous Health']
const SMALL = ['Guardian', 'Resist Magic', 'Inner Fire']
const at = (names: readonly string[], rank: number): Record<string, number> => Object.fromEntries(names.map((n) => [n, rank]))

test('mixed ranks, big buffs at VII and small ones at base: a +1 comes after every bigger gain, however cheap', () => {
  const a = buffs(MIXED, at(BIG, 7))
  assert.equal(nextMotesLabel(a, false), 'Next motes: Talisman of Kragg +11 HP')
  assert.deepEqual(a.next.map((n) => n.name), ['Talisman of Kragg', 'Infusion of Spirit', ...SMALL, 'Riotous Health'])
  assert.deepEqual(a.next.map((n) => [n.next.motes, nextGainText(n, 1)]).slice(-1), [[128, '+1 STA']], 'a big buff whose next rank shows +1 is small too')
})

test('all at VII: the biggest real gain leads and Inner Fire is last', () => {
  const a = buffs(MIXED, at(MIXED, 7))
  assert.equal(nextMotesLabel(a, false), 'Next motes: Talisman of Kragg +11 HP')
  assert.equal(a.next.at(-1)?.name, 'Inner Fire')
})

test('one at X: it leaves the list, and the next real gain leads', () => {
  const a = buffs(MIXED, { 'Talisman of Kragg': 10 })
  assert.equal(nextMotesLabel(a, false), 'Next motes: Infusion of Spirit +2 STR, +1 STA and 1 more')
  assert.ok(!a.next.some((n) => n.name === 'Talisman of Kragg'))
  assert.deepEqual(a.next.slice(-3).map((n) => n.name), SMALL)
})

test('+1 to several stats is more than 1 point, so it is not put last', () => {
  const stat = (key: string, amount: number): unknown => ({ key, amount, percent: false, line: '' })
  const buff = (name: string, grants: unknown[]): UnlockSpell => ({ name, at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', mana: 50, castTimeMs: 3000, grants }) as UnlockSpell
  const spells = [buff('One', [stat('STR', 34)]), buff('Three', ['STR', 'STA', 'AGI'].map((k) => stat(k, 20)))]
  const a = adviseSet([gem('One'), gem('Three')], { spells, level: 50, ranks: held({ Three: 7 }), classes: OWNER, kind: 'buff' })
  assert.deepEqual(a.next.map((n) => n.name), ['Three', 'One'])
})

test('a set with only small gains left says so and names none as a good buy', () => {
  assert.equal(nextMotesLabel(buffs(SMALL), false), 'Next motes: only small gains left')
  const a = adviseSet([gem('Inner Fire', { seen: true }), gem('Talisman of Kragg', { seen: false })], { spells: REAL.spells, level: 55, ranks: null, classes: OWNER, kind: 'buff' })
  assert.equal(nextMotesLabel(a, true), 'Next motes: only small gains left on the spells you have')
  assert.equal(nextMotesLabel(a, false), 'Next motes: Talisman of Kragg +11 HP (not seen)', 'a real gain not seen yet before a small one')
})

test('a suggested Buffs set never leads with a small rounded-up gain, at any level asked', () => {
  for (const level of [30, 50, 55, 60]) {
    const set = suggestSpellSet(REAL, OWNER, level, { kind: 'buff' })
    const a = adviseSet(set.gems, { spells: REAL.spells, level, ranks: null, classes: OWNER, kind: 'buff' })
    assert.ok(!['Inner Fire', 'Guardian', 'Shroud of the Spirits'].includes(a.next[0].name), `${String(level)}: ${a.next[0].name}`)
  }
})

test('a rank already bought makes the next one dearer: a cheaper spell passes it', () => {
  assert.equal(buffs(['Talisman of Kragg', 'Riotous Health'], { 'Talisman of Kragg': 6 }).next[0].name, 'Riotous Health')
})

test('a rank that rounding hides says so, with the first one that shows', () => {
  const a = buffs(['Spirit of Bih`Li'])
  assert.equal(nextGainText(a.next[0]), 'no change until II')
  assert.equal(nextMotesLabel(a, false), 'Next motes: only small gains left')
})

test('a Combat set ranks damage, healing and debuffs apart, its own kind first, and the line says which it answers', () => {
  const set = suggestSpellSet(REAL, OWNER, 55, { kind: 'damage' })
  const a = adviseSet(set.gems, { spells: REAL.spells, level: 55, ranks: null, classes: OWNER, kind: 'damage' })
  assert.deepEqual(kindsOf(a.next), ['damage', 'proc', 'heal', 'debuff'])
  assert.equal(a.next.find((n) => n.kind === 'proc')?.name, 'Spirit of the Puma')
  for (const kind of kindsOf(a.next)) {
    const per = a.next.filter((n) => n.kind === kind).map((n) => n.perMote)
    assert.deepEqual(per, [...per].sort((x, y) => y - x), kind)
  }
  // The set keeps its area spell beside the Puma, and that one gains the most.
  assert.match(nextMotesLabel(a, false), /^Next motes for damage: Torrent of Poison \+\d+ dmg$/)
  // The pet has no gem here: what motes do for it is said in the Pet set.
  const forPet = (kind: 'damage' | 'pet'): string[] => {
    const gems = suggestSpellSet(REAL, OWNER, 55, { kind }).gems
    return adviseSet(gems, { spells: REAL.spells, level: 55, ranks: null, classes: OWNER, kind }).flat.filter((f) => f.words.includes('for a pet')).map((f) => f.name)
  }
  assert.deepEqual([forPet('damage'), forPet('pet')], [[], ['Spirit of the Howler']])
})

test('Spirit of the Puma is offered motes up to X; the step to XI is the raid ingredient\'s, never motes', () => {
  const puma = (rank: number): ReturnType<typeof adviseSet> =>
    adviseSet([gem('Spirit of the Puma')], { spells: REAL.spells, level: 55, ranks: held({ 'Spirit of the Puma': rank }), classes: OWNER, kind: 'damage' })
  assert.deepEqual(puma(9).next[0].rungs.map((r) => [r.rank, r.motes, r.raid === true]), [[10, 512, false], [11, 0, true]])
  assert.equal(nextMotesLabel(puma(9), false), 'Next motes: Spirit of the Puma lasts longer, stronger proc')
  assert.deepEqual([puma(10).next, puma(10).flat[0].words], [[], 'At rank X: motes take it no further.'])
})

test('the table keeps the kinds apart whatever column sorts it, each cut to its own cap', () => {
  const rows = (['heal', 'damage', 'damage', 'damage', 'heal'] as const).map((kind, n) => ({ kind, n }))
  const at = (all: boolean): ReturnType<typeof gainsByKind<{ kind: 'heal' | 'damage'; n: number }>> => gainsByKind(rows, { kinds: ['damage', 'heal'], cap: 2, all })
  assert.deepEqual(at(false).groups.map((g) => [g.kind, g.rows.map((x) => x.n)]), [['damage', [1, 2]], ['heal', [0, 4]]])
  assert.deepEqual([at(false).short, at(true).short], [4, 4])
  assert.deepEqual(at(true).groups[0].rows.map((x) => x.n), [1, 2, 3])
})

test('a Heals set leads with its heals', () => {
  const a = adviseSet([gem('Ice Strike'), gem('Slug\'s Healing')], { spells: REAL.spells, level: 55, ranks: null, classes: OWNER, kind: 'heal' })
  assert.equal(nextMotesLabel(a, false), 'Next motes for healing: Slug\'s Healing +24 heal')
})

test('a buff the player\'s own pick does not stack with adds nothing, in the list and asked alone', () => {
  const pick = { name: 'Talisman of Altuna', contests: [{ name: 'Talisman of Kragg', certainty: 'exact' as const, leftOut: true as const }] }
  const at = { spells: REAL.spells, level: 55, ranks: null, classes: OWNER, kind: 'buff' as const }
  const words = 'Does not stack with Talisman of Altuna, so it adds nothing here.'
  const a = adviseSet([gem('Talisman of Kragg'), pick], at)
  assert.deepEqual([a.next.map((n) => n.name), a.flat], [['Talisman of Altuna'], [{ name: 'Talisman of Kragg', words }]])
  assert.equal(adviseSet([gem('Talisman of Kragg')], { ...at, among: [gem('Talisman of Kragg'), pick] }).flat[0].words, words)
})

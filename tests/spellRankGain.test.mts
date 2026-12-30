// WHAT ONE MORE RANK REALLY GIVES (src/shared/spellRankGain.ts; owner, 2026-12-30: "Inner fire adds so little, why
// is it recommended for upgrade first?").
//
// THE CLAIM UNDER TEST: a buff is worth every stat it gives by the classes' own weights, before rounding; what is
// shown is the game's rounded figure; health given on cast is not counted again; a percent, a regen and a proc
// have no measured rate and claim nothing.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { isShortProcBuff } from '../src/shared/spellCombatRoles'
import { liftedUnlocks } from '../src/shared/spellEra'
import type { StackSpellView } from '../src/shared/spellStack'
import { gainsText, gainTier, rankLadder, uselessGrowth, type RankLadder } from '../src/shared/spellRankGain'

const REAL = liftedUnlocks(buildLevelUnlocks())
const WSM = ['WAR', 'SHM', 'MNK'] as never
const spell = (name: string): UnlockSpell => {
  const s = REAL.spells.find((x) => x.name === name)
  assert.ok(s, name)
  return s
}
const ladder = (name: string, level = 60, classes: never = WSM): RankLadder => {
  const l = rankLadder(spell(name), { level, classes })
  assert.ok(l, name)
  return l
}
const near = (a: number, b: number, why: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${String(a)}, not ${String(b)}`)
const made = (grants: unknown[], over: Partial<UnlockSpell> = {}): UnlockSpell =>
  ({ name: 'Made', at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', mana: 50, castTimeMs: 3000, grants, ...over }) as UnlockSpell
const stat = (key: string, amount: number, percent = false): unknown => ({ key, amount, percent, line: '' })

test('the worth of a rank is read before rounding: 20 HP and 365 HP both grow 3%, 0.6 and 10.95 HP', () => {
  near(ladder('Inner Fire').perRank, (20 + 2 * 2) * 0.03, 'HP 20 and AC 2 at weight 2')
  assert.equal(gainsText(ladder('Inner Fire').gainsAt(1)), '+1 HP')
  near(ladder('Talisman of Kragg', 55).perRank, 365 * 0.03, 'HP alone: the HP on cast is the same health')
  assert.equal(gainsText(ladder('Talisman of Kragg', 55).gainsAt(1)), '+11 HP')
})

test('a buff of several stats is credited with all of them', () => {
  near(ladder('Avatar').perRank, (100 + 100 + 50 + 50) * 0.03, 'ATK, STR, DEX and AGI')
  assert.equal(ladder('Avatar').gainsAt(1).length, 4)
  assert.ok(ladder('Infusion of Spirit').perRank > ladder('Riotous Health').perRank)
})

test('a page that states its health twice counts it once', () => {
  const l = ladder('Blessing of Temperance', 55, ['CLR'] as never)
  assert.equal(gainsText(l.gainsAt(1)), '+24 HP, +1 AC')
  near(l.perRank, (800 + 40 * 2) * 0.03, 'HP and AC')
})

test('a stat of no use to the classes counts for nothing, and is named when it is all there is', () => {
  const s = made([stat('HASTE', 20, true), stat('CHA', 60)])
  assert.equal(rankLadder(s, { level: 50, classes: WSM }), null)
  assert.deepEqual(uselessGrowth(s, { level: 50, classes: WSM }), ['CHA'])
  assert.deepEqual(uselessGrowth(s, { level: 50, classes: ['ENC'] as never }), [])
  near(rankLadder(s, { level: 50, classes: ['ENC'] as never })?.perRank ?? 0, 60 * 0.25 * 0.03, 'an Enchanter uses it')
})

test('a penalty that grows is taken off, and shown', () => {
  const l = rankLadder(made([stat('STR', 100), stat('AC', -20)]), { level: 50, classes: WSM })
  near(l?.perRank ?? 0, (100 - 40) * 0.03, 'STR less AC')
  assert.equal(gainsText(l?.gainsAt(1) ?? []), '+3 STR, -1 AC')
  assert.equal(rankLadder(made([stat('STR', 10), stat('AC', -20)]), { level: 50, classes: WSM }), null, 'worse with every rank')
})

test('a percent, a regen kept up and a weapon proc claim nothing', () => {
  assert.equal(rankLadder(made([stat('HASTE', 40, true)]), { level: 50, classes: WSM }), null)
  assert.equal(rankLadder(made([], { proc: true }), { level: 50, classes: WSM }), null)
  for (const name of ['Regeneration', 'Chloroplast', 'Regrowth']) assert.equal(rankLadder(spell(name), { level: 60, classes: WSM }), null, name)
})

test('a short weapon proc buff lasts longer at every rank and its proc is stronger at every second, with no number; a long or permanent one nothing', () => {
  const l = ladder('Spirit of the Puma', 55)
  assert.equal(l.kind, 'proc')
  assert.deepEqual(l.values, [], 'the seconds are not known: the owner\'s log has VIII at about 175')
  assert.equal(gainsText(l.gainsAt(1)), 'lasts longer')
  assert.equal(gainsText(l.gainsAt(2)), 'lasts longer, stronger proc')
  for (const name of ['Shroud of Death', 'Instrument of Nife']) assert.notEqual(rankLadder(spell(name), { level: 60, classes: WSM })?.kind, 'proc', name)
  assert.equal(rankLadder(made([], { proc: true, durationMs: 36 * 60_000 }), { level: 50, classes: WSM }), null)
  assert.equal(rankLadder(made([stat('HASTE', 40, true)], { durationMs: 60_000 }), { level: 50, classes: WSM }), null, 'length alone is claimed for a proc buff only')
})

test('which proc buffs are short is Combat\'s own rule, the client\'s length before the page\'s', () => {
  const s = made([], { proc: true, durationMs: 60_000 })
  const permanent = new Map([[s.name, { buffDurationFormula: 50, buffDuration: 0 } as StackSpellView]])
  const paged = { level: 55, classes: WSM }
  const client = { ...paged, views: permanent }
  assert.deepEqual([isShortProcBuff(s, paged), rankLadder(s, paged)?.kind], [true, 'proc'])
  assert.deepEqual([isShortProcBuff(s, client), rankLadder(s, client)], [false, null])
})

test('a gain of 1 point in all is small; two stats of 1, a penalty of an enemy\'s and words are not', () => {
  const of = (...amounts: number[]): { label: string; amount: number }[] => amounts.map((amount) => ({ label: 'STR', amount }))
  assert.deepEqual([gainTier('buff', of(1)), gainTier('buff', of(1, 1)), gainTier('buff', of(2)), gainTier('buff', [])], [1, 0, 0, 2])
  assert.equal(gainTier('buff', of(2, -1)), 1, 'what a penalty takes back is no gain')
  assert.deepEqual([gainTier('debuff', of(-1)), gainTier('debuff', of(-1, -1))], [1, 0])
  assert.equal(gainTier('proc', [{ label: 'lasts longer' }]), 0)
})

test('a debuff is the points it takes off the enemy, each alike', () => {
  const l = ladder('Malosi', 55)
  assert.equal(l.kind, 'debuff')
  near(l.perRank, 4 * 60 * 0.03, 'four resists by 60')
  assert.ok(l.gainsAt(1).every((g) => g.amount === -2))
})

test('damage and healing are one cast, all ticks counted: a big spell is worth more than a small one', () => {
  assert.equal(ladder('Ice Strike', 55).kind, 'damage')
  assert.ok(ladder('Ice Strike', 55).perRank > ladder('Frost Strike', 55).perRank * 3)
  assert.equal(ladder('Slug\'s Healing').kind, 'heal')
})

test('the words: signs, and a long list cut', () => {
  const gains = [{ label: 'STR', amount: 3 }, { label: 'AC', amount: -1 }, { label: 'DEX', amount: 2 }]
  assert.equal(gainsText(gains), '+3 STR, -1 AC, +2 DEX')
  assert.equal(gainsText(gains, 2), '+3 STR, -1 AC and 1 more')
  assert.equal(gainsText([]), '')
})

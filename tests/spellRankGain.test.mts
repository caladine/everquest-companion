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
import { liftedUnlocks } from '../src/shared/spellEra'
import { gainsText, rankLadder, uselessGrowth, type RankLadder } from '../src/shared/spellRankGain'

const REAL = liftedUnlocks(buildLevelUnlocks())
const WSM = ['WAR', 'SHM', 'MNK'] as never
const spell = (name: string): UnlockSpell => {
  const s = REAL.spells.find((x) => x.name === name)
  assert.ok(s, name)
  return s
}
const ladder = (name: string, level = 60, classes: never = WSM): RankLadder => {
  const l = rankLadder(spell(name), level, classes)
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
  assert.equal(rankLadder(s, 50, WSM), null)
  assert.deepEqual(uselessGrowth(s, 50, WSM), ['CHA'])
  assert.deepEqual(uselessGrowth(s, 50, ['ENC'] as never), [])
  near(rankLadder(s, 50, ['ENC'] as never)?.perRank ?? 0, 60 * 0.25 * 0.03, 'an Enchanter uses it')
})

test('a penalty that grows is taken off, and shown', () => {
  const l = rankLadder(made([stat('STR', 100), stat('AC', -20)]), 50, WSM)
  near(l?.perRank ?? 0, (100 - 40) * 0.03, 'STR less AC')
  assert.equal(gainsText(l?.gainsAt(1) ?? []), '+3 STR, -1 AC')
  assert.equal(rankLadder(made([stat('STR', 10), stat('AC', -20)]), 50, WSM), null, 'worse with every rank')
})

test('a percent, a regen kept up and a weapon proc claim nothing', () => {
  assert.equal(rankLadder(made([stat('HASTE', 40, true)]), 50, WSM), null)
  assert.equal(rankLadder(made([], { proc: true }), 50, WSM), null)
  for (const name of ['Regeneration', 'Chloroplast', 'Regrowth']) assert.equal(rankLadder(spell(name), 60, WSM), null, name)
})

test('a short weapon proc buff gains length at every rank and a proc rank at every second; a long or permanent one nothing', () => {
  const l = ladder('Spirit of the Puma', 55)
  assert.equal(l.kind, 'proc')
  assert.deepEqual([l.values[0], l.values[10]], [60, 120], 'a tenth of the base a rank')
  assert.equal(gainsText(l.gainsAt(1)), '+6 sec')
  assert.equal(gainsText(l.gainsAt(2)), '+6 sec, +1 proc rank')
  for (const name of ['Shroud of Death', 'Instrument of Nife']) assert.notEqual(rankLadder(spell(name), 60, WSM)?.kind, 'proc', name)
  assert.equal(rankLadder(made([], { proc: true, durationMs: 36 * 60_000 }), 50, WSM), null)
  assert.equal(rankLadder(made([stat('HASTE', 40, true)], { durationMs: 60_000 }), 50, WSM), null, 'length alone is claimed for a proc buff only')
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

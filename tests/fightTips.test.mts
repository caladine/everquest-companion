// FIGHT TIPS (W5): the pure half of the Outgoing card's Fight tips tab (`fightTips.ts`).
//
// "This fight" is the first kodiak of `tests/fixtures/r1-kodiak-fight.log`, its record exactly as
// the engine counts it (`engine/crates/fold/tests/own_tally.rs` pins the same numbers off the same
// file): 33 swings, 19 hits, 3 crits, 11 misses, 2 parries, 1 dodge; 6 casts, 1 fizzle. "Your usual"
// is synthetic, so each tip's comparison can be set on either side of its line.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fightReport,
  noTipNote,
  wasTanking,
  MIN_SWINGS,
  type FightReport
} from '../src/renderer/src/features/combat/fightTips'
import type { OwnTally } from '../src/shared/combat'

const ZERO: OwnTally = {
  swings: 0, hits: 0, crits: 0, miss: 0, dodge: 0, parry: 0, riposte: 0, block: 0,
  spellHits: 0, resists: 0, casts: 0, fizzles: 0, interrupts: 0, ownMs: 0
}

/** The first kodiak, as the engine records it. */
const KODIAK: OwnTally = { ...ZERO, swings: 33, hits: 19, crits: 3, miss: 11, parry: 2, dodge: 1, spellHits: 6, casts: 6, fizzles: 1, ownMs: 36_000 }

const usual = (t: Partial<OwnTally>, fights = 20): { fights: number; total: OwnTally } => ({ fights, total: { ...ZERO, ...t } })
const report = (own: OwnTally, u: ReturnType<typeof usual> | null, tanking = false): FightReport =>
  fightReport(own, u, { durationSec: 39, tanking })
const keys = (r: FightReport): string[] => r.tips.map((t) => t.key)

test('the swing rows are hits plus each avoidance, and add up to the swings', () => {
  const r = report(KODIAK, null)
  assert.ok(r.melee)
  assert.deepEqual(
    r.melee.rows.map((x) => [x.key, x.count]),
    [['hit', 19], ['miss', 11], ['dodge', 1], ['parry', 2], ['riposte', 0], ['block', 0]]
  )
  assert.equal(r.melee.rows.reduce((n, x) => n + x.count, 0), 33)
  assert.equal(Math.round(r.melee.hitPct), 58)
  assert.equal(Math.round(r.melee.critPct), 16)
  assert.equal(Math.round(r.melee.uptimePct ?? -1), 92)
})

test('with no other fight to compare, no tip calls anything high or low, and the note says why', () => {
  const r = report(KODIAK, null)
  assert.deepEqual(r.tips, [])
  assert.match(noTipNote(r), /none to compare with/)
})

test('a hit rate 10 points under your usual is a red fix that quotes both numbers', () => {
  const r = report(KODIAK, usual({ swings: 400, hits: 300 }))
  const t = r.tips.find((x) => x.key === 'hit-low')
  assert.ok(t)
  assert.equal(t.tone, 'fix')
  assert.match(t.text, /Hit rate 58%, below your usual 75%/)
  assert.match(t.text, /plain misses were 33%/)
})

test('5 to 10 points under is a gold tip; within 5 says nothing; 5 over is green', () => {
  assert.equal(report(KODIAK, usual({ swings: 1000, hits: 640 })).tips.find((x) => x.key === 'hit-low')?.tone, 'tip')
  assert.deepEqual(keys(report(KODIAK, usual({ swings: 1000, hits: 600 }))), [])
  const good = report(KODIAK, usual({ swings: 1000, hits: 500 }))
  assert.deepEqual(keys(good), ['hit-high'])
  assert.equal(good.tips[0].tone, 'good')
})

test('a fight or a usual too small to judge gets no melee tip', () => {
  const small = { ...KODIAK, swings: MIN_SWINGS - 1, hits: 5 }
  assert.deepEqual(keys(report(small, usual({ swings: 400, hits: 300 }))), [])
  assert.deepEqual(keys(report(KODIAK, usual({ swings: 99, hits: 90 }))), [])
})

test('front-side avoidance over your usual says attack from behind, unless you were tanking', () => {
  const parried = { ...KODIAK, parry: 5, riposte: 2, miss: 4 }
  const u = usual({ swings: 400, hits: 230, parry: 8 })
  const r = report(parried, u)
  const t = r.tips.find((x) => x.key === 'front')
  assert.ok(t)
  assert.match(t.text, /^21% of your swings were parried, riposted or blocked \(your usual 2%\)/)
  assert.match(t.text, /attack from behind/)
  assert.equal(report(parried, u, true).tips.find((x) => x.key === 'front'), undefined)
})

test('fizzles over your usual need at least two in the fight', () => {
  const u = usual({ casts: 100, fizzles: 2 })
  assert.deepEqual(keys(report(KODIAK, u)), [], 'one fizzle in six is not called out')
  const r = report({ ...KODIAK, fizzles: 2 }, u)
  assert.deepEqual(keys(r), ['fizzle'])
  assert.match(r.tips[0].text, /^2 of 6 casts fizzled \(33%, your usual 2%\)/)
})

test('resists 10 points over your usual are a tip', () => {
  const r = report({ ...KODIAK, resists: 3, spellHits: 5 }, usual({ spellHits: 90, resists: 10 }))
  assert.deepEqual(keys(r), ['resist'])
  assert.match(r.tips[0].text, /^3 spells resisted \(38%, your usual 10%\)/)
})

test('two lost interrupts are stated with no comparison at all', () => {
  const r = report({ ...KODIAK, interrupts: 2 }, null)
  assert.deepEqual(keys(r), ['interrupt'])
  assert.match(r.tips[0].text, /^2 casts were interrupted/)
})

test('tips run red, then gold, then green', () => {
  const r = report({ ...KODIAK, interrupts: 3, hits: 10, swings: 33 }, usual({ swings: 400, hits: 300 }))
  assert.deepEqual(r.tips.map((t) => t.tone), ['fix', 'tip'])
})

test('a segment you neither swung nor cast in has neither block', () => {
  const r = report(ZERO, null)
  assert.equal(r.melee, null)
  assert.equal(r.spells, null)
})

test('tanking means the mobs swung at you at least half as often as you swung, ten times or more', () => {
  assert.equal(wasTanking(20, 33), true)
  assert.equal(wasTanking(9, 10), false)
  assert.equal(wasTanking(10, 33), false)
})

test('the no-tip note names how many fights your usual is', () => {
  assert.equal(noTipNote(report(KODIAK, usual({ swings: 400, hits: 230 }, 1))), 'Nothing stands out against your usual (your last fight).')
  assert.equal(noTipNote(report(KODIAK, usual({ swings: 400, hits: 230 }, 30))), 'Nothing stands out against your usual (your last 30 fights).')
})

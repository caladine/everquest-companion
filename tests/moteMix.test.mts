// Motes and fragments together (dshep82, issue #56, 2026-12-26; docs/community/requirements/mote-calculator.md):
// shared/moteMix.ts, held to a search of every order on small piles, with the points of the committed item data.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GRADE_COUNT, gradeWorks, moteSteps, moteTable, planHeld, stepTotals, type MoteFamily, type MoteQuery, type MoteStep, type MoteTable } from '../src/shared/moteCalc.ts'
import { bothHeld, EMPTY_MOTE_FEED, heldCounts, MOTE_CALC_DEFAULT, moteQuery, parseMoteCalc, typeCount, type MoteFeed } from '../src/shared/moteCalcState.ts'
import { familyList, mixBuy, mixEnoughText, mixRowTakes, mixSavingsText, mixShortText, mixSpentText, mixTakes, mixVoidNote } from '../src/shared/moteCalcText.ts'
import { mixBuys, mixPlan, type MixHeld, type MixPlan, type MixStep, type MixUse } from '../src/shared/moteMix.ts'

const items = (JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'main', 'data', 'items.json'), 'utf8')) as { items: Record<string, { stats?: { flags?: string[] } }> }).items
const TABLE = moteTable((name) => items[name.toLowerCase()]?.stats?.flags) as MoteTable

const q = (o: Partial<MoteQuery> = {}): MoteQuery => ({ item: true, cur: 0, x: 0, want: 10, fam: 'm', ...o })
const pile = (o: Record<number, number>): number[] => Array.from({ length: GRADE_COUNT }, (_, g) => o[g] ?? 0)
const hold = (m: Record<number, number> = {}, f: Record<number, number> = {}): MixHeld => ({ m: pile(m), f: pile(f) })
const mixes = (p: MixPlan): MixStep[] => p.rows.filter((r): r is MixStep => r.kind === 'mix')
const said = (list: readonly MixUse[]): string => list.map((u) => `${String(u.n)}${u.fam}${String(u.grade)}`).join(' ')
const pts = (o: { item: boolean }, fam: MoteFamily, g: number): number => (o.item ? TABLE[fam][g].item : TABLE[fam][g].spell)

test('the points this rests on: a fragment gives more than the mote of its grade, on an item and on a spell', () => {
  assert.deepEqual(TABLE.m.map((p) => p.item), [1, 1, 2, 4, 5, 6, 7, 8, 9, 10])
  assert.deepEqual(TABLE.f.map((p) => p.item), [2, 3, 4, 6, 8, 11, 16, 22, 32, 45])
  for (let g = 0; g < GRADE_COUNT; g++) assert.ok(TABLE.f[g].item > TABLE.m[g].item && TABLE.f[g].spell > TABLE.m[g].spell, String(g))
})

test('the mix beats either family alone: +4 to +6 with 4 Major motes, 2 Major fragments and 3 Greater motes', () => {
  const held = hold({ 4: 4, 5: 3 }, { 4: 2 })
  const p = mixPlan(TABLE, q({ cur: 4, want: 6 }), held)
  const [a, b] = mixes(p)
  // 5 + 5 + 5 + 8 = 23 on a 16 point step leaves 7; 7 + 18 = 25 of 32
  assert.equal(said(a.use), '3m4 1f4')
  assert.deepEqual([a.short, b.carried, said(b.use), b.short], [0, 7, '3m5', 7])
  assert.deepEqual([p.points, p.short, p.over, said(p.spent)], [48, 7, 0, '3m4 1f4 3m5'])
  assert.deepEqual([b.buy.m, b.buy.f], [{ grade: 5, n: 2 }, { grade: 5, n: 1 }])
  // alone: the motes leave 4 over and are 10 points short, the fragments do the first step and none of the second
  for (const [fam, missing] of [['m', 10], ['f', 32]] as const) {
    const rows = moteSteps(TABLE, q({ cur: 4, want: 6, fam }))
    const plan = planHeld(TABLE, q({ cur: 4, want: 6, fam }), rows, { counts: held[fam], condense: false })
    const short = rows.reduce((n, r, i) => n + (r.kind === 'mote' ? plan[i].short * r.each : 0), 0)
    assert.ok(short >= missing && missing > p.short, `${fam}: ${String(short)}`)
  }
})

test('enough of both: nothing is missing, the fewest points are left over, and the small ones go first', () => {
  // 16 points: two Major fragments are exact, four Major motes leave 4, and a Grand fragment is kept
  const p = mixPlan(TABLE, q({ cur: 4, want: 5 }), hold({ 4: 9 }, { 4: 2, 7: 5 }))
  assert.deepEqual([p.short, p.over, said(p.spent)], [0, 0, '2f4'])
  // the same points from a Major mote and fragments of two grades: the Major fragment goes, the Grand one stays
  const kept = mixPlan(TABLE, q({ cur: 4, want: 5 }), hold({}, { 4: 2, 7: 5 }))
  assert.equal(said(kept.spent), '2f4')
  const big = mixPlan(TABLE, q({ cur: 4, want: 5 }), hold({}, { 7: 5 }))
  assert.deepEqual([big.short, big.over, said(big.spent)], [0, 6, '1f7'])
})

test('what is missing sits on the lowest steps: 20 Infinite fragments do the last steps, not the first', () => {
  const p = mixPlan(TABLE, q(), hold({}, { 9: 20 }))
  assert.deepEqual([p.points, p.short, p.over], [1023, 123, 0])
  const rows = mixes(p)
  assert.deepEqual(rows.map((r) => r.short), [1, 2, 4, 8, 16, 32, 60, 0, 0, 0])
  assert.equal(said(rows[6].use), '1f9', 'the first one starts on the +6 bar, 60 points in')
  assert.equal(rows.reduce((n, r) => n + r.use.reduce((a, u) => a + u.n, 0), 0), 20)
})

test('a grade is spent only on a step it works on, and never past the last mote step', () => {
  // Major works to +5 alone: 9 of them cannot help +5 to +6
  const p = mixPlan(TABLE, q({ cur: 4, want: 6 }), hold({ 4: 9 }, {}))
  assert.deepEqual(mixes(p).map((r) => [said(r.use), r.short]), [['4m4', 0], ['', 28]])
  for (const r of mixes(mixPlan(TABLE, q({ cur: 2, x: 1, want: 9 }), hold({ 1: 9, 2: 5, 4: 7, 6: 3, 8: 2 }, { 0: 4, 3: 3, 5: 6, 7: 2 })))) {
    for (const u of r.use) assert.ok(gradeWorks(TABLE, { item: true, fam: u.fam }, u.grade, r.from), `${said([u])} on +${String(r.from)}`)
  }
})

test('nothing held, or no count known: every step is both one-family plans side by side', () => {
  for (const o of [{}, { item: false }, { cur: 4, x: 15, want: 8 }, { cur: 3, want: 9, copyPoints: 40 }, { cur: 6, want: 11, voids: 2 }]) {
    const p = mixPlan(TABLE, q(o), hold())
    assert.equal(p.short, p.points)
    assert.equal(p.spent.length, 0)
    for (const fam of ['m', 'f'] as const) {
      const alone = moteSteps(TABLE, q({ ...o, fam })).filter((r): r is MoteStep => r.kind === 'mote')
      assert.deepEqual(mixes(p).map((r) => [r.from, r.buy[fam].grade, r.buy[fam].n]), alone.map((r) => [r.from, r.grade, r.count]), `${JSON.stringify(o)} ${fam}`)
      assert.deepEqual(mixBuys(p.rows, fam), stepTotals(moteSteps(TABLE, q({ ...o, fam })), null).takes)
    }
    assert.deepEqual(p.rows.filter((r) => r.kind !== 'mix').map((r) => [r.kind, r.from]), moteSteps(TABLE, q(o)).filter((r) => r.kind !== 'mote').map((r) => [r.kind, r.from]), 'void motes, spare copies and +11 are the same rows')
  }
})

test('void motes, spare copies and the bar count as in the one-family plan', () => {
  const p = mixPlan(TABLE, q({ cur: 8, x: 43, want: 10, voids: 1, copyPoints: 16 }), hold({ 8: 30 }, { 8: 2 }))
  assert.deepEqual(p.rows.map((r) => [r.kind, r.from]), [['mix', 8], ['void', 9]])
  const first = p.rows[0] as MixStep
  assert.deepEqual([first.need, first.covered, p.points], [213, 16, 197])
  // 197 points: 22 Ascendant motes are 198, one over; no pile of 9s and 32s is 197
  assert.deepEqual([p.short, p.over, said(p.spent)], [0, 1, '22m8'])
  assert.equal(mixPlan(TABLE, q({ cur: 3, want: 5, copyPoints: 16 }), hold())?.rows[1].kind, 'copies')
})

test('a spell takes any grade at any rank', () => {
  const p = mixPlan(TABLE, q({ item: false, cur: 5, want: 7 }), hold({ 0: 3, 4: 2 }, { 1: 1, 6: 1 }))
  // 96 points: 3 + 4 + 32 = 39 and the Superior fragment's 128 would leave 71 over; 128 alone leaves 32
  assert.deepEqual([p.points, p.short, p.over, said(p.spent)], [96, 0, 32, '1f6'])
})

// ---- against a search of every order ---------------------------------------------------------------

interface Best {
  short: number
  over: number
  /** how many of each kind, the highest first: the Infinite fragment, the Infinite mote, the Ascendant fragment… */
  spent: number[]
}
const KEPT = Array.from({ length: GRADE_COUNT * 2 }, (_, i) => ({ fam: (i % 2 === 0 ? 'f' : 'm') as MoteFamily, grade: GRADE_COUNT - 1 - Math.floor(i / 2) }))
const better = (a: Best, b: Best): boolean => {
  if (a.short !== b.short) return a.short < b.short
  if (a.over !== b.over) return a.over < b.over
  const at = a.spent.findIndex((n, i) => n !== b.spent[i])
  return at >= 0 && a.spent[at] < b.spent[at]
}

/** Every way to climb: at each point put in any piece that works on the level reached, or get one point elsewhere. */
function search(o: MoteQuery, held: MixHeld): Best {
  const steps = moteSteps(TABLE, o).filter((r): r is MoteStep => r.kind === 'mote')
  const ends: number[] = []
  let total = 0
  for (const r of steps) ends.push((total += r.need - r.covered))
  const left = KEPT.map((k) => held[k.fam][k.grade])
  const memo = new Map<string, Best>()
  const from = (at: number): Best => {
    if (at >= total) return { short: 0, over: at - total, spent: KEPT.map(() => 0) }
    const key = `${String(at)}|${left.join(',')}`
    const seen = memo.get(key)
    if (seen) return seen
    const level = steps[ends.findIndex((e) => at < e)].from
    const gap = from(at + 1)
    let best: Best = { ...gap, short: gap.short + 1 }
    KEPT.forEach((k, i) => {
      if (left[i] === 0 || !gradeWorks(TABLE, { item: o.item, fam: k.fam }, k.grade, level)) return
      left[i] -= 1
      const then = from(at + pts(o, k.fam, k.grade))
      left[i] += 1
      const mine = { ...then, spent: then.spent.map((n, j) => (j === i ? n + 1 : n)) }
      if (better(mine, best)) best = mine
    })
    memo.set(key, best)
    return best
  }
  return from(0)
}

/** The plan played as the game would: every piece on a step it works on, the bar filled, the gaps where it says. */
function played(o: MoteQuery, p: MixPlan): Best {
  let carry = 0
  let short = 0
  for (const r of mixes(p)) {
    assert.equal(r.carried, Math.min(carry, r.need - r.covered), 'what a step starts with is what the one before left')
    const each = r.use.flatMap((u) => Array.from({ length: u.n }, () => pts(o, u.fam, u.grade)))
    const sum = each.reduce((a, n) => a + n, 0)
    const room = r.need - r.covered - carry - r.short
    for (const u of r.use) assert.ok(gradeWorks(TABLE, { item: o.item, fam: u.fam }, u.grade, r.from))
    if (each.length > 0) assert.ok(sum - Math.max(...each) < room, `+${String(r.from)}: every piece goes in before the level is reached`)
    assert.ok(carry + r.short + sum >= r.need - r.covered || r.short === 0, 'a short step is filled, no more')
    short += r.short
    carry = carry + r.short + sum - (r.need - r.covered)
    assert.ok(carry >= 0, `+${String(r.from)} is filled`)
  }
  return { short, over: carry, spent: KEPT.map((k) => p.spent.find((u) => u.fam === k.fam && u.grade === k.grade)?.n ?? 0) }
}

/** A small generator, so a failure names its own case. */
function rolls(seed: number): (n: number) => number {
  let x = seed
  return (n) => {
    x = (x * 1103515245 + 12345) % 2147483648
    return Math.floor((x / 2147483648) * n)
  }
}

test('on small piles the plan is the best of every order: fewest missing, then fewest over, then the high grades kept', () => {
  const roll = rolls(56)
  for (let n = 0; n < 400; n++) {
    const cur = roll(7)
    const item = roll(5) > 0
    const o = q({ item, cur, x: cur > 0 ? roll(2 ** cur) : 0, want: Math.min(10, cur + 1 + roll(3)), copyPoints: item && roll(4) === 0 ? roll(20) : 0 })
    const held = hold()
    const top = item ? Math.min(GRADE_COUNT, o.want + 1) : 6
    for (let k = 0; k < 5; k++) (held[roll(2) === 0 ? 'm' : 'f'] as number[])[Math.max(0, top - 1 - roll(5))] += 1 + roll(3)
    const p = mixPlan(TABLE, o, held)
    const mine = played(o, p)
    const best = search(o, held)
    const label = JSON.stringify({ o, held })
    assert.deepEqual([mine.short, mine.over], [p.short, p.over], label)
    assert.deepEqual(mine, best, label)
    for (const k of KEPT) assert.ok((p.spent.find((u) => u.fam === k.fam && u.grade === k.grade)?.n ?? 0) <= held[k.fam][k.grade], label)
  }
})

test('it stays instant: the whole climb with 99,999 of every grade', () => {
  const all = hold(Object.fromEntries(pile({}).map((_n, g) => [g, 99_999])), Object.fromEntries(pile({}).map((_n, g) => [g, 99_999])))
  const start = performance.now()
  for (const item of [true, false]) {
    const p = mixPlan(TABLE, q({ item }), all)
    assert.deepEqual([p.short, p.over], [0, 0])
    played(q({ item }), p)
  }
  assert.ok(performance.now() - start < 1500, `${String(Math.round(performance.now() - start))} ms`)
})

// ---- the stored state and the words -----------------------------------------------------------------

const FEED: MoteFeed = { ...EMPTY_MOTE_FEED, who: 'Tester', m: pile({ 4: 4 }), f: pile({ 4: 2 }) }

test('old stored state loads with the one-family plan, and its picks and typed counts are kept', () => {
  const old = JSON.stringify({ kind: 'item', cur: 4, x: 3, want: 7, fam: 'f', condense: true, picks: { 4: 5 }, typed: { who: 'Tester', m: { 2: 40 }, f: { 6: 7 } } })
  const s = parseMoteCalc(old)
  assert.deepEqual([s.mix, s.fam, s.condense, s.picks, s.typed], [false, 'f', true, { 4: 5 }, { who: 'Tester', m: { 2: 40 }, f: { 6: 7 } }])
  assert.equal(MOTE_CALC_DEFAULT.mix, false)
  const on = parseMoteCalc(JSON.stringify({ ...s, mix: true }))
  assert.deepEqual([on.mix, on.fam, on.picks, on.typed], [true, 'f', s.picks, s.typed], 'Both is kept, with the family, picks and counts under it')
  assert.equal(parseMoteCalc(JSON.stringify({ ...s, mix: 'yes' })).mix, false)
  assert.deepEqual(moteQuery(on).picks, { 4: 5 }, 'the one-family plan is untouched by it')
})

test('both families are read and typed, each on its own', () => {
  const s = typeCount(typeCount({ ...MOTE_CALC_DEFAULT, mix: true }, FEED, { fam: 'f', grade: 5 }, 9), FEED, { fam: 'm', grade: 5 }, 3)
  const held = bothHeld(s, FEED)
  assert.deepEqual([held.m.counts[4], held.m.counts[5], held.f.counts[4], held.f.counts[5], held.typed, held.blank], [4, 3, 2, 9, true, false])
  assert.deepEqual(typeCount(MOTE_CALC_DEFAULT, FEED, 2, 8).typed.m, { 2: 8 }, 'a bare grade is still the family in force')
  assert.equal(heldCounts(s, FEED).counts[5], 3)
  assert.equal(bothHeld(MOTE_CALC_DEFAULT, EMPTY_MOTE_FEED).blank, true)
  assert.equal(bothHeld(MOTE_CALC_DEFAULT, { ...EMPTY_MOTE_FEED, f: pile({}) }).blank, false, 'one family read is a count known')
})

test('every count says whether it is motes or fragments', () => {
  const p = mixPlan(TABLE, q({ cur: 4, want: 6 }), hold({ 4: 4, 5: 3 }, { 4: 2 }))
  const [a, b] = mixes(p)
  assert.equal(mixTakes(a), '3 Major motes + 1 Major fragment')
  assert.equal(mixTakes(b), '3 Greater motes, short 7 points')
  assert.equal(mixBuy(b), '2 Greater motes or 1 Greater fragment')
  assert.equal(mixSpentText(p.spent), 'of yours 3 Major motes, 1 Major fragment, 3 Greater motes')
  assert.equal(mixShortText(p.short, mixBuys(p.rows, 'm'), mixBuys(p.rows, 'f')), 'Still short 7 points: 2 Greater motes or 1 Greater fragment.')
  const none = mixes(mixPlan(TABLE, q({ cur: 5, want: 6 }), hold()))[0]
  assert.equal(mixTakes(none), '6 Greater motes or 3 Greater fragments')
  assert.equal(mixTakes(mixes(mixPlan(TABLE, q({ cur: 0, want: 3 }), hold({}, { 9: 1 })))[1]), 'Nothing more')
  assert.equal(mixEnoughText(0), 'You hold enough.')
  assert.equal(mixEnoughText(2), 'You hold enough, with 2 points left over.')
  assert.equal(familyList([{ grade: 9, n: 1 }], 'f'), '1 Infinite fragment')
  const tail = mixPlan(TABLE, q({ cur: 8, want: 10, voids: 1 }), hold()).rows[1]
  assert.equal(mixRowTakes(tail), '1 Void-Touched Potential')
  assert.equal(tail.kind === 'void' && mixVoidNote('item', tail, [{ grade: 9, n: 51 }], [{ grade: 9, n: 12 }]), 'or 51 Infinite motes or 12 Infinite fragments')
  const saves = { motes: 1, points: 512 }
  assert.equal(mixSavingsText({ ...saves, takes: [{ grade: 9, n: 51 }] }, { ...saves, takes: [{ grade: 9, n: 12 }] }), 'The void mote saves 512 points: 51 Infinite motes or 12 Infinite fragments.')
})

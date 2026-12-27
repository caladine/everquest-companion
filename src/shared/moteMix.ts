// moteMix.ts — MOTES AND FRAGMENTS TOGETHER (dshep82, issue #56, 2026-12-26: "calculate upgrades using whichever
// combination of motes and fragments is most efficient"; requirements/mote-calculator.md). Pure. The one-family sums are
// moteCalc.ts, whose rules hold here: a grade works on an item up to its max tier, extra points carry over, the points
// are the item data's. Nothing here condenses: two into one is one family's own, and stays the one-family plan's button.
//
// THE RULE, in this order:
//   1. the fewest points still missing after spending what the player holds of both families;
//   2. then the fewest points left over at the end of the climb;
//   3. then the higher grades are kept: as few as can be of the Infinite fragment, then of the Infinite mote, then of the
//      Ascendant fragment, and so on down.
// On a step the player's own go in FIRST and what is missing comes after them (`settle`). The other way round, bought
// pieces that overshoot finish the level before the player's own last piece is in, and a grade at its limit is then lost.
// What to get (`buyIn`) is played through the steps, so what is asked for always finishes the climb.
//
// TWO GOALS (owner, 2026-12-26: "we need it to be 'minimum for next level' and 'maximize spillover'"). MINIMUM is the
// rule above. MAX SPILLOVER, an item's alone, since a spell takes every grade at any rank: when the climb is covered,
//   2. the fewest pieces of the grades that still work where the mote steps end (`Climb.end`), the highest first: those
//      can be put in there directly, so they are never spent only to spill;
//   3. then the MOST points past the end: fill the last step with the small ones, and finish with the biggest;
//   4. then the higher grades kept, as above.
// When the climb is not covered there is nothing to spill, and the plan is Minimum's.
//
// HOW. The climb is a line of points, the mote steps end to end. A mote or fragment is a length of it that must START
// before its grade's last step ends (`until`); where it ends is free, since the extra carries over. A pile can be laid
// with no gap from 0 exactly when it can in the order of `until + each`, the soonest first (Jackson's rule, 1955: a start
// limit is a due date for the end). So one pass over the kinds in that order, a mark per point reached, finds every
// total a pile of the player's can reach (`reach`). The total wanted is the least that covers the climb, else the most
// there is. Rule 3 is then a search per kind, the highest first: the fewest of it that still reach that total. All of it
// is exact, and tests/moteMix.test.mts holds it to a search of every order on small piles.

import { ITEM_MERGE_MAX_TIER } from './itemStats'
import { bestGrade, climbTail, GRADE_COUNT, layClimb, pointsOf, stepTotals, voidSavings, type MoteFamily, type MoteQuery, type MoteTable, type PlainStep, type VoidStep } from './moteCalc'

/** What the player holds of each family, by grade. */
export type MixHeld = Readonly<Record<MoteFamily, readonly number[]>>

/** `min`: the fewest points left over. `spill`: the most points pushed past the end. */
export type MixGoal = 'min' | 'spill'

export interface MixUse {
  fam: MoteFamily
  grade: number
  n: number
  /** points each */
  each: number
}

/** One step done with both families. */
export interface MixStep {
  kind: 'mix'
  from: number
  /** the step's points, less what the bar holds */
  need: number
  /** of those, what spare copies cover */
  covered: number
  /** points the steps before leave for this one */
  carried: number
  /** the player's own to spend here, in the order they go in: the one worth the most last, so every one goes in */
  use: MixUse[]
  /** points the last of them pushes past this step */
  spill: number
  /** points still missing on this step */
  short: number
  /** what to get in one family alone, after the player's own (`buyIn`); 0 when the ones got for the step before do it */
  buy: Record<MoteFamily, { grade: number; n: number }>
}
export type MixRow = MixStep | PlainStep | VoidStep

export interface MixPlan {
  rows: MixRow[]
  /** the points motes and fragments are asked for */
  points: number
  /** of those, what the player's own do not cover */
  short: number
  /** points left over at the end */
  over: number
  /** where the climb ends when the player's own cover it and no other step follows: the level and the points on its bar */
  end: { level: number; bar: number } | null
  /** everything of the player's the steps spend */
  spent: MixUse[]
  /** the void motes of each kind on the steps */
  voids: number
  beyonds: number
}

/** One family and grade the player holds some of. */
interface Kind {
  fam: MoteFamily
  grade: number
  each: number
  /** the point of the climb it must start before */
  until: number
  have: number
  /** it still works where the mote steps end */
  later: boolean
}

/** A mote step's place on the line of points. */
interface Span {
  from: number
  need: number
  covered: number
  at: number
  width: number
}

const FAMILIES = ['m', 'f'] as const
/** The higher grade first, a fragment before the mote of its grade: the order rule 3 keeps them in. */
const keepFirst = (a: Kind, b: Kind): number => b.grade - a.grade || (a.fam === b.fam ? 0 : a.fam === 'f' ? -1 : 1)

/** The steps motes do, end to end, and the steps spare copies cover whole. */
function spansOf(q: MoteQuery): { spans: Span[]; copies: PlainStep[]; total: number; end: number } {
  const c = layClimb(q)
  const spans: Span[] = []
  const copies: PlainStep[] = []
  let total = 0
  for (let s = q.cur; s < c.end; s++) {
    const need = c.needOf(s)
    const covered = c.covered.get(s) ?? 0
    if (need - covered <= 0) {
      copies.push({ kind: 'copies', from: s, need })
      continue
    }
    spans.push({ from: s, need, covered, at: total, width: need - covered })
    total += need - covered
  }
  return { spans, copies, total, end: c.end }
}

/** The kinds held that work somewhere on the climb, in the order a pile is laid in. */
function kindsOf(t: MoteTable, q: MoteQuery, held: MixHeld, line: { spans: readonly Span[]; total: number; end: number }): Kind[] {
  const out: Kind[] = []
  for (const fam of FAMILIES) {
    for (let grade = 0; grade < GRADE_COUNT; grade++) {
      const have = Math.max(0, Math.floor(held[fam][grade] ?? 0))
      const past = q.item ? line.spans.find((s) => s.from >= t[fam][grade].max) : undefined
      const until = past === undefined ? line.total : past.at
      if (have > 0 && until > 0) out.push({ fam, grade, each: pointsOf(t, { item: q.item, fam }, grade), until, have, later: !q.item || t[fam][grade].max > line.end })
    }
  }
  return out.sort((a, b) => a.until + a.each - (b.until + b.each) || keepFirst(b, a))
}

/** Every total a pile reaches with no gap from 0, with at most `caps[i]` of kind i: 1 where it does. */
function reach(kinds: readonly Kind[], caps: readonly number[], size: number): Uint8Array {
  const ok = new Uint8Array(size)
  const used = new Int32Array(size)
  ok[0] = 1
  kinds.forEach((k, i) => {
    used.fill(0)
    for (let end = k.each; end < size; end++) {
      const start = end - k.each
      if (ok[end] === 1 || ok[start] === 0 || start >= k.until || used[start] >= caps[i]) continue
      ok[end] = 1
      used[end] = used[start] + 1
    }
  })
  return ok
}

/** The total to lay: the least that covers the climb, else the most the pile reaches. */
function goalOf(ok: Uint8Array, total: number): number {
  for (let n = total; n < ok.length; n++) if (ok[n] === 1) return n
  for (let n = total - 1; n > 0; n--) if (ok[n] === 1) return n
  return 0
}

/** The fewest of kind `i` with which `ok` still holds, the other kinds as they are. */
function least(kinds: readonly Kind[], counts: number[], at: { i: number; size: number }, ok: (r: Uint8Array) => boolean): void {
  let lo = 0
  let hi = counts[at.i]
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    counts[at.i] = mid
    if (ok(reach(kinds, counts, at.size))) hi = mid
    else lo = mid + 1
  }
  counts[at.i] = lo
}

/** How many of each kind to spend: the fewest of the highest kind that still reach the total, then of the next. */
function fewest(kinds: readonly Kind[], total: number, goal: MixGoal): { counts: number[]; sum: number } {
  const size = total + Math.max(1, ...kinds.map((k) => k.each))
  const counts = kinds.map((k) => Math.min(k.have, Math.ceil(size / k.each)))
  const order = kinds.map((_k, i) => i).sort((a, b) => keepFirst(kinds[a], kinds[b]))
  let sum = goalOf(reach(kinds, counts, size), total)
  if (goal === 'spill' && sum >= total) {
    // the kinds that work past the end are held back first, then the most that the rest reach is the total to lay
    const covers = (r: Uint8Array): boolean => r.includes(1, total)
    for (const i of order) if (kinds[i].later) least(kinds, counts, { i, size }, covers)
    sum = reach(kinds, counts, size).lastIndexOf(1)
  }
  for (const i of order) least(kinds, counts, { i, size }, (r) => r[sum] === 1)
  return { counts, sum }
}

interface Laid {
  kind: Kind
  start: number
}

/** Where each one spent starts. A pile short of the climb goes on the latest steps it works on, so what is missing is on
 *  the lowest, where the small grades that fill it work. */
function starts(kinds: readonly Kind[], counts: readonly number[], line: { spans: readonly Span[]; total: number }): Laid[] {
  const laid: Laid[] = []
  let at = 0
  kinds.forEach((kind, i) => {
    for (let n = 0; n < counts[i]; n++) {
      laid.push({ kind, start: at })
      at += kind.each
    }
  })
  if (at >= line.total) return laid
  let next = line.total
  for (let i = laid.length - 1; i >= 0; i--) {
    next = Math.min(laid[i].kind.until - 1, next - laid[i].kind.each)
    laid[i].start = next
  }
  return settle(laid, line.spans)
}

/** The pieces on each step are moved back to its start, so the gap, if one is left, comes after them. Each stays on its
 *  step, so as many points are missing as before. */
function settle(laid: Laid[], spans: readonly Span[]): Laid[] {
  let i = 0
  let done = 0
  for (const s of spans) {
    const first = i
    while (i < laid.length && laid[i].start < s.at + s.width) i++
    let at = Math.max(s.at, done)
    const packed = laid.slice(first, i).map((p) => (at += p.kind.each) - p.kind.each)
    packed.forEach((start, k) => (laid[first + k].start = start))
    done = at
  }
  return laid
}

const addUse = (list: MixUse[], k: Kind): void => {
  const seen = list.find((u) => u.fam === k.fam && u.grade === k.grade)
  if (seen) seen.n += 1
  else list.push({ fam: k.fam, grade: k.grade, n: 1, each: k.each })
}
const smallFirst = (list: MixUse[]): MixUse[] => list.sort((a, b) => a.grade - b.grade || (a.fam === b.fam ? 0 : a.fam === 'm' ? -1 : 1))
/** The order they go in on one step: the one worth the most last. Any piece but the last must leave the step open. */
const lastBiggest = (list: MixUse[]): MixUse[] => smallFirst(list).sort((a, b) => a.each - b.each)

/** The steps with what is laid on them: a piece is spent on the step it starts in, and its extra carries over. */
function fillSteps(spans: readonly Span[], laid: readonly Laid[]): MixStep[] {
  const steps = spans.map((s): MixStep => ({ kind: 'mix', from: s.from, need: s.need, covered: s.covered, carried: 0, use: [], spill: 0, short: s.width, buy: { m: { grade: 0, n: 0 }, f: { grade: 0, n: 0 } } }))
  for (const p of laid) {
    const end = p.start + p.kind.each
    spans.forEach((s, i) => {
      const over = Math.min(end, s.at + s.width) - Math.max(p.start, s.at)
      if (over <= 0) return
      steps[i].short -= over
      if (p.start < s.at) steps[i].carried += over
      else {
        addUse(steps[i].use, p.kind)
        steps[i].spill += Math.max(0, end - (s.at + s.width))
      }
    })
  }
  for (const s of steps) lastBiggest(s.use)
  return steps
}

/**
 * What to get in one family alone, in the grade that family's own plan shows the step with. Each step is played: what
 * the step before really leaves, then the player's own in their order until the level is reached, then the fewest bought
 * that finish it. So their extra counts on the next step, and an own piece their extra leaves no room for is not counted.
 * With nothing held these are the one-family plan's own counts.
 */
function buyIn(t: MoteTable, q: MoteQuery, steps: MixStep[], fam: MoteFamily): void {
  let bar = 0
  for (const s of steps) {
    const width = s.need - s.covered
    for (const u of s.use) bar += u.each * Math.min(u.n, Math.max(0, Math.ceil((width - bar) / u.each)))
    const grade = bestGrade(t, { item: q.item, fam }, s.from, width - bar)
    const each = pointsOf(t, { item: q.item, fam }, grade)
    const n = Math.max(0, Math.ceil((width - bar) / each))
    s.buy[fam] = { grade, n }
    bar += n * each - width
  }
}

/** Where `over` points past the mote steps leave the item: they run on through the levels, to the +10 bar at most. */
function endOf(q: MoteQuery, from: number, over: number): { level: number; bar: number } {
  let level = from
  let bar = over + (level === q.cur ? q.x : 0)
  while (level < ITEM_MERGE_MAX_TIER && bar >= 2 ** level) bar -= 2 ** level++
  return { level, bar: q.item || level < ITEM_MERGE_MAX_TIER ? Math.min(bar, 2 ** level - 1) : 0 }
}

/**
 * The climb with both families: every step with what of the player's goes on it and what is still missing. `goal`
 * `spill` is an item's alone; a spell or a discipline is planned as `min`.
 */
export function mixPlan(t: MoteTable, q: MoteQuery, held: MixHeld, goal: MixGoal = 'min'): MixPlan {
  const line = spansOf(q)
  const kinds = kindsOf(t, q, held, line)
  const { counts, sum } = fewest(kinds, line.total, q.item ? goal : 'min')
  const steps = fillSteps(line.spans, starts(kinds, counts, line))
  for (const fam of FAMILIES) buyIn(t, q, steps, fam)
  const over = Math.max(0, sum - line.total)
  const rows: MixRow[] = [...steps, ...line.copies].sort((a, b) => a.from - b.from)
  const spent: MixUse[] = []
  kinds.forEach((k, i) => {
    if (counts[i] > 0) spent.push({ fam: k.fam, grade: k.grade, n: counts[i], each: k.each })
  })
  const tail = climbTail(layClimb(q), over)
  const { voids, beyonds } = stepTotals(tail, null)
  const short = Math.max(0, line.total - sum)
  const end = short === 0 && tail.length === 0 && line.total > 0 ? endOf(q, line.end, over) : null
  return { rows: [...rows, ...tail], points: line.total, short, over, end, spent: smallFirst(spent), voids, beyonds }
}

/** Per grade, what the short steps take in one family alone, the grades with none left out. */
export function mixBuys(rows: readonly MixRow[], fam: MoteFamily): { grade: number; n: number }[] {
  const sums = new Map<number, number>()
  for (const r of rows) if (r.kind === 'mix') sums.set(r.buy[fam].grade, (sums.get(r.buy[fam].grade) ?? 0) + r.buy[fam].n)
  return [...sums].filter(([, n]) => n > 0).sort(([a], [b]) => a - b).map(([grade, n]) => ({ grade, n }))
}

/** The counts a step shows large: the player's own it spends by family, else what it takes in either family (`or`). */
export function mixCounts(r: MixStep): { n: number; fam: MoteFamily; or: boolean }[] {
  if (r.use.length === 0) return r.short === 0 ? [] : FAMILIES.map((fam) => ({ n: r.buy[fam].n, fam, or: fam === 'f' }))
  return FAMILIES.flatMap((fam) => {
    const n = r.use.reduce((a, u) => a + (u.fam === fam ? u.n : 0), 0)
    return n > 0 ? [{ n, fam, or: false }] : []
  })
}

/** What the void motes on these rows save, in one family's motes (`voidSavings`). The grades picked under one family are
 *  not Both's, which shows no picker. */
export function mixSavings(t: MoteTable, q: MoteQuery, rows: readonly MixRow[], fam: MoteFamily): ReturnType<typeof voidSavings> {
  return voidSavings(t, { ...q, fam, picks: {} }, rows.filter((r): r is VoidStep => r.kind === 'void'))
}

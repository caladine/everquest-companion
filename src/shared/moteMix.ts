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
// What is missing is put on the LOWEST steps the player's own leave open, where the small grades that fill it work.
//
// HOW. The climb is a line of points, the mote steps end to end. A mote or fragment is a length of it that must START
// before its grade's last step ends (`until`); where it ends is free, since the extra carries over. A pile can be laid
// with no gap from 0 exactly when it can in the order of `until + each`, the soonest first (Jackson's rule, 1955: a start
// limit is a due date for the end). So one pass over the kinds in that order, a mark per point reached, finds every
// total a pile of the player's can reach (`reach`). The total wanted is the least that covers the climb, else the most
// there is. Rule 3 is then a search per kind, the highest first: the fewest of it that still reach that total. All of it
// is exact, and tests/moteMix.test.mts holds it to a search of every order on small piles.

import { bestGrade, climbTail, GRADE_COUNT, layClimb, pointsOf, voidSavings, type MoteFamily, type MoteQuery, type MoteTable, type PlainStep, type VoidStep } from './moteCalc'

/** What the player holds of each family, by grade. */
export type MixHeld = Readonly<Record<MoteFamily, readonly number[]>>

export interface MixUse {
  fam: MoteFamily
  grade: number
  n: number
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
  /** the player's own to spend here, the small ones first */
  use: MixUse[]
  /** points still missing on this step */
  short: number
  /** the missing points in one family alone, in the grade that family's own plan shows the step with */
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
function spansOf(q: MoteQuery): { spans: Span[]; copies: PlainStep[]; total: number } {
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
  return { spans, copies, total }
}

/** The kinds held that work somewhere on the climb, in the order a pile is laid in. */
function kindsOf(t: MoteTable, q: MoteQuery, held: MixHeld, line: { spans: readonly Span[]; total: number }): Kind[] {
  const out: Kind[] = []
  for (const fam of FAMILIES) {
    for (let grade = 0; grade < GRADE_COUNT; grade++) {
      const have = Math.max(0, Math.floor(held[fam][grade] ?? 0))
      const past = q.item ? line.spans.find((s) => s.from >= t[fam][grade].max) : undefined
      const until = past === undefined ? line.total : past.at
      if (have > 0 && until > 0) out.push({ fam, grade, each: pointsOf(t, { item: q.item, fam }, grade), until, have })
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

/** How many of each kind to spend: the fewest of the highest kind that still reach the total, then of the next. */
function fewest(kinds: readonly Kind[], total: number): { counts: number[]; goal: number } {
  const size = total + Math.max(1, ...kinds.map((k) => k.each))
  const counts = kinds.map((k) => Math.min(k.have, Math.ceil(size / k.each)))
  const goal = goalOf(reach(kinds, counts, size), total)
  const order = kinds.map((_k, i) => i).sort((a, b) => keepFirst(kinds[a], kinds[b]))
  for (const i of order) {
    let lo = 0
    let hi = counts[i]
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      counts[i] = mid
      if (reach(kinds, counts, size)[goal] === 1) hi = mid
      else lo = mid + 1
    }
    counts[i] = lo
  }
  return { counts, goal }
}

/** Where each one spent starts. A pile short of the climb is moved as late as it may start, so the gaps are the lowest. */
function starts(kinds: readonly Kind[], counts: readonly number[], total: number): { kind: Kind; start: number }[] {
  const laid: { kind: Kind; start: number }[] = []
  let at = 0
  kinds.forEach((kind, i) => {
    for (let n = 0; n < counts[i]; n++) {
      laid.push({ kind, start: at })
      at += kind.each
    }
  })
  if (at >= total) return laid
  let next = total
  for (let i = laid.length - 1; i >= 0; i--) {
    next = Math.min(laid[i].kind.until - 1, next - laid[i].kind.each)
    laid[i].start = next
  }
  return laid
}

const addUse = (list: MixUse[], k: Kind): void => {
  const seen = list.find((u) => u.fam === k.fam && u.grade === k.grade)
  if (seen) seen.n += 1
  else list.push({ fam: k.fam, grade: k.grade, n: 1 })
}
const smallFirst = (list: MixUse[]): MixUse[] => list.sort((a, b) => a.grade - b.grade || (a.fam === b.fam ? 0 : a.fam === 'm' ? -1 : 1))

/** The steps with what is laid on them: a piece is spent on the step it starts in, and its extra carries over. */
function fillSteps(spans: readonly Span[], laid: readonly { kind: Kind; start: number }[]): MixStep[] {
  const steps = spans.map((s): MixStep => ({ kind: 'mix', from: s.from, need: s.need, covered: s.covered, carried: 0, use: [], short: s.width, buy: { m: { grade: 0, n: 0 }, f: { grade: 0, n: 0 } } }))
  for (const p of laid) {
    const end = p.start + p.kind.each
    spans.forEach((s, i) => {
      const over = Math.min(end, s.at + s.width) - Math.max(p.start, s.at)
      if (over <= 0) return
      steps[i].short -= over
      if (p.start >= s.at) addUse(steps[i].use, p.kind)
      else steps[i].carried += over
    })
  }
  for (const s of steps) smallFirst(s.use)
  return steps
}

/**
 * What the missing points are in one family alone. A step short with nothing of the player's on it is taken as bought in
 * that family's grade, so its extra counts on the next short step, as the one-family plan counts it; with nothing held at
 * all these are that plan's own counts.
 */
function buyIn(t: MoteTable, q: MoteQuery, steps: MixStep[], fam: MoteFamily): void {
  let extra = 0
  for (const s of steps) {
    const grade = bestGrade(t, { item: q.item, fam }, s.from)
    const each = pointsOf(t, { item: q.item, fam }, grade)
    const n = s.short === 0 ? 0 : Math.ceil(Math.max(0, s.short - extra) / each)
    s.buy[fam] = { grade, n }
    extra = s.short > 0 && s.use.length === 0 ? extra + n * each - s.short : 0
  }
}

/** The climb with both families: every step with what of the player's goes on it and what is still missing. */
export function mixPlan(t: MoteTable, q: MoteQuery, held: MixHeld): MixPlan {
  const line = spansOf(q)
  const kinds = kindsOf(t, q, held, line)
  const { counts, goal } = fewest(kinds, line.total)
  const steps = fillSteps(line.spans, starts(kinds, counts, line.total))
  for (const fam of FAMILIES) buyIn(t, q, steps, fam)
  const over = Math.max(0, goal - line.total)
  const rows: MixRow[] = [...steps, ...line.copies].sort((a, b) => a.from - b.from)
  const spent: MixUse[] = []
  kinds.forEach((k, i) => {
    if (counts[i] > 0) spent.push({ fam: k.fam, grade: k.grade, n: counts[i] })
  })
  const tail = climbTail(layClimb(q), over)
  const voids = tail.filter((r) => r.kind === 'void' && r.by === 'touched').length
  const beyonds = tail.filter((r) => r.kind === 'beyond' || (r.kind === 'void' && r.by === 'beyond')).length
  return { rows: [...rows, ...tail], points: line.total, short: Math.max(0, line.total - goal), over, spent: smallFirst(spent), voids, beyonds }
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

/** What the void motes on these rows save, in one family's motes (`voidSavings`). */
export function mixSavings(t: MoteTable, q: MoteQuery, rows: readonly MixRow[], fam: MoteFamily): ReturnType<typeof voidSavings> {
  return voidSavings(t, { ...q, fam }, rows.filter((r): r is VoidStep => r.kind === 'void'))
}

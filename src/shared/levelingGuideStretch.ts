// shared/levelingGuideStretch.ts — what the log proves about the level inside ONE stretch between two
// known moments (a ding, a reincarnation, one of your own `/who` rows), for levelingGuideSpans.ts.
//
// WHY (owner's log, 2026-12-28): a loadout swap prints nothing. A ding to 48, two evenings on the
// level-55 loadout, back, ding 49: every hour between the dings was filed at 48. And play after the
// last ding stayed at that ding's level until a later ding disproved it: 11.3 hours at 55 sat at 49
// for nine days, then vanished. So a stretch is cut where a swap can hide, and each part is filed
// only on evidence; the rest is at no known level.
//
//   * A login can follow a swap (character select), so each login starts a new session.
//   * AN EXPERIENCE LINE WITH NO PERCENT IS THE CAP'S: a loadout below it states one. So a change
//     from one kind of line to the other inside a session is a swap too. A few odd lines (`ODD_LINES`)
//     among the other kind are not: party experience too small to state, or the cap stating one.
//   * The Dungeon Crawl's reward line never states a percent, at any level: it says nothing here.
// Pure.

import type { ProgressionSnap } from './progressionTypes'

/** Index of the last value <= t in an ascending array, or -1. */
export function lastAtOrBefore(xs: readonly number[], t: number): number {
  let lo = 0
  let hi = xs.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (xs[mid] <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

export interface LevelSpan {
  t0: number
  t1: number
  level: number
}

/** At most this many lines of one kind, close among the other kind, are not a swap. */
export const ODD_LINES = 5
/** How far a run of lines speaks for the time after it when a swap follows (the guide's active gap). */
const NEAR_MS = 10 * 60_000

/** A line's stated percent, or -1 when it printed none. */
export const statedOf =
  ({ expFlag, expPct }: ProgressionSnap) =>
  (i: number): number =>
    (expFlag[i] & 1) === 0 && expPct[i] >= 0 ? expPct[i] : -1

/** The experience lines after `t0` and before `t1`: first and last index (last < first: none). */
export function linesIn(snap: ProgressionSnap, t0: number, t1: number): { lo: number; hi: number } {
  return { lo: lastAtOrBefore(snap.expTs, t0) + 1, hi: lastAtOrBefore(snap.expTs, t1 - 1) }
}

/** The percents stated after `t0` and before `t1`, added up. */
export function statedSum(snap: ProgressionSnap, t0: number, t1: number): number {
  const stated = statedOf(snap)
  const { lo, hi } = linesIn(snap, t0, t1)
  let sum = 0
  for (let i = lo; i <= hi; i++) sum += Math.max(0, stated(i))
  return sum
}

/** A Dungeon Crawl's reward line: in its completion's second, with no percent whatever the level. */
const isCrawlReward = (snap: ProgressionSnap, i: number): boolean => {
  const crawls = snap.crawlTs ?? []
  return crawls[lastAtOrBefore(crawls, snap.expTs[i])] === snap.expTs[i]
}

/** The line `j` in [from, to] that best splits the stated percents of lines lo..hi into two groups,
 *  lo..j-1 and j..hi: the least squared distance of their logs from each group's mean. */
export function percentShift(stated: (i: number) => number, lo: number, hi: number, range: { from: number; to: number }): number | null {
  const sum = [0]
  const sq = [0]
  for (let i = lo; i <= hi; i++) {
    const x = Math.log(Math.max(stated(i), 0.001))
    sum.push((sum.at(-1) ?? 0) + x)
    sq.push((sq.at(-1) ?? 0) + x * x)
  }
  // the squared distance from their mean of the logs of lines a..b-1, counted from lo
  const spread = (a: number, b: number): number => (b <= a ? 0 : sq[b] - sq[a] - (sum[b] - sum[a]) ** 2 / (b - a))
  let at: number | null = null
  let least = Infinity
  for (let j = range.from; j <= range.to; j++) {
    const cost = spread(0, j - lo) + spread(j - lo, hi - lo + 1)
    if (cost < least) [least, at] = [cost, j]
  }
  return at
}

/** A session's percents per kill change this many times over at one line: two loadouts played, with no login. */
const SHIFT = 8
/** Fewer lines than this on a side show no change. */
const SHIFT_LINES = 8

/** The stated lines among lo..hi pay alike enough to be one loadout's. */
export function steady(snap: ProgressionSnap, lo: number, hi: number): boolean {
  const stated = statedOf(snap)
  const logs: number[] = []
  for (let i = lo; i <= hi; i++) if (stated(i) > 0) logs.push(Math.log(stated(i)))
  const at = percentShift((i) => Math.exp(logs[i]), 0, logs.length - 1, { from: SHIFT_LINES, to: logs.length - SHIFT_LINES })
  if (at === null) return true
  const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length
  return Math.abs(mean(logs.slice(0, at)) - mean(logs.slice(at))) < Math.log(SHIFT)
}

interface Run {
  /** its lines state no percent: the cap's */
  cap: boolean
  first: number
  last: number
  n: number
  /** one loadout's by what its lines pay (`steady`): only then does an end's level hold through it */
  steady: boolean
}

/** The runs of one kind of line among lines lo..hi, with the odd few inside another kind merged into it. */
function runsOf(snap: ProgressionSnap, lo: number, hi: number): Run[] {
  const stated = statedOf(snap)
  const raw: Run[] = []
  for (let i = lo; i <= hi; i++) {
    const cap = stated(i) < 0
    if (cap && isCrawlReward(snap, i)) continue
    const at = snap.expTs[i]
    const run = raw.at(-1)
    if (run?.cap === cap) Object.assign(run, { last: at, n: run.n + 1 })
    else raw.push({ cap, first: at, last: at, n: 1, steady: true })
  }
  const out: Run[] = []
  raw.forEach((run, k) => {
    const prev = out.at(-1)
    const next = raw.at(k + 1)
    const odd = run.n <= ODD_LINES && prev !== undefined && next !== undefined && prev.n > run.n && run.first - prev.last <= NEAR_MS && next.first - run.last <= NEAR_MS
    if (prev !== undefined && (odd || prev.cap === run.cap)) Object.assign(prev, { last: run.last, n: prev.n + run.n })
    else out.push({ ...run })
  })
  for (const run of out) run.steady = run.cap || steady(snap, lastAtOrBefore(snap.expTs, run.first - 1) + 1, lastAtOrBefore(snap.expTs, run.last))
  return out
}

export interface Session {
  t0: number
  t1: number
  runs: Run[]
  /** a credited kill in it: with no experience line, a farmed grey that says no level */
  kills: boolean
}

/** The stretch cut at its logins (one in its last second too: a /who right after it is the next session's). */
export function sessionsOf(snap: ProgressionSnap, t0: number, t1: number): Session[] {
  const logins = snap.offlineEnd.filter((t) => t > t0 && t <= t1)
  const starts = [t0, ...logins]
  return starts.map((s, k) => {
    const e = starts[k + 1] ?? t1
    // a session's own first line can share the login's second
    const { lo, hi } = linesIn(snap, k === 0 ? s : s - 1, e)
    return { t0: s, t1: e, runs: runsOf(snap, lo, hi), kills: lastAtOrBefore(snap.killTs, e - 1) > lastAtOrBefore(snap.killTs, s) }
  })
}

/** Whether the stretch holds the cap's lines, more than an odd few among the other kind. */
export const holdsCapLines = (sessions: readonly Session[]): boolean => sessions.some((s) => s.runs.some((r) => r.cap))

/** The levels the evidence allows a stretch's parts; null: not known, left out. */
export interface Known {
  /** from the stretch's start until something could have changed */
  first: number | null
  /** from the last moment something could have changed until its end */
  last: number | null
  /** stated percents anywhere else */
  mid: number | null
  /** a session between with no experience line and no kill */
  idle: number | null
  /** the cap, for lines with no percent; null when no evidence says which cap */
  cap: (t: number) => number | null
  /** the level stated at the stretch's start and at its end: a run at another level begins at its own
   *  first line and ends soon after its last */
  ends: { from: number | null; to: number | null }
}

type Add = (t0: number, t1: number, level: number | null) => void

/** A session at the edges of its stretch: the levels its start and its end are stated at, if they are. */
interface Edges {
  /** the stretch starts here / ends here */
  opens: boolean
  closes: boolean
}

/** A session with no experience line: at its stated edge's level, else as `Known.idle` says. */
function fileQuiet(s: Session, known: Known, { opens, closes }: Edges): number | null {
  if (opens) return known.ends.from ?? (closes ? known.ends.to : null)
  if (closes) return known.ends.to
  return s.kills ? null : known.idle
}

/** A session's runs of lines, each at its own level, from the session's start to its end. */
function fileRuns(s: Session, known: Known, { opens, closes }: Edges, add: Add): void {
  const { from, to } = known.ends
  const levels = s.runs.map((r, j) => {
    if (r.cap) return known.cap(r.first)
    const head = opens && j === 0 && r.steady ? known.first : null
    const tail = closes && j === s.runs.length - 1 && r.steady ? known.last : null
    return head ?? tail ?? known.mid
  })
  // the stated level holds from the stretch's start to a first line at another
  const entered = opens && from !== null && from !== levels[0]
  if (entered) add(s.t0, Math.min(s.runs[0].first, s.t0 + NEAR_MS), from)
  const left = closes && to !== null && to !== levels.at(-1)
  s.runs.forEach((r, j) => {
    const start = j > 0 || entered ? r.first : s.t0
    const next = s.runs.at(j + 1)?.first
    const end = next === undefined && !left ? s.t1 : Math.min(r.last + NEAR_MS, next ?? s.t1)
    add(start, end, levels[j])
  })
}

/** Each part of a stretch at the level its own evidence gives; a part at no known level is absent. */
export function fileParts(sessions: readonly Session[], known: Known): LevelSpan[] {
  const out: LevelSpan[] = []
  const add: Add = (t0, t1, level) => {
    const prev = out.at(-1)
    if (level === null || t1 <= t0) return
    if (prev?.t1 === t0 && prev.level === level) prev.t1 = t1
    else out.push({ t0, t1, level })
  }
  sessions.forEach((s, k) => {
    const edges: Edges = { opens: k === 0, closes: k === sessions.length - 1 }
    if (s.runs.length === 0) add(s.t0, s.t1, fileQuiet(s, known, edges))
    else fileRuns(s, known, edges, add)
  })
  return out
}

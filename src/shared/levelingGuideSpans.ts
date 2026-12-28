// shared/levelingGuideSpans.ts — the level the player was at, stretch by stretch, for the Leveling
// guide's farm rows (moved out of levelingGuideLog.ts, which re-exports it). Pure.
//
// WHERE THE LEVEL CAN'T BE KNOWN, THE TIME IS LEFT OUT, never guessed (2026-12-28; the guide says how
// much). The evidence, strongest first:
//   1. a ding, a reincarnation, and your own `/who` row: the level at that moment;
//   2. ONE LEVEL OF PERCENTS: between a ding to N and the ding to N+1 the stated percents add up to one
//      level when they are all one loadout's (the owner's 450 such pairs: 6.7 to 106.7, but for one
//      mixed pair at 143). Then every stated line is at N, however many logins lie between;
//   3. an experience line with no percent is the cap's, 50 or 55 by the day and by what was reached;
//   4. the swap rules below, for two moments at different levels.
// What is between is cut at the logins and at each change of kind (levelingGuideStretch.ts).
//
// AFTER THE LAST KNOWN MOMENT the play stays at its level across logins while the log shows no second
// loadout (`swapSeen`, `tailSwap`): most players have one. From the first sign on, only the moment's own
// session is at its level: a login may follow a swap, so later play waits for the next ding or /who (the
// owner's Dec 14 to 23, 2026: 11.3 hours on the level-55 loadout filed at 49, and gone at the next ding).

import type { LevelEvent } from './types'
import type { ProgressionSnap } from './progressionTypes'
import { levelCapOn } from './planner/statCaps'
import { fileParts, holdsCapLines, lastAtOrBefore, linesIn, ODD_LINES, percentShift, sessionsOf, statedOf, statedSum, steady, type LevelSpan, type Session } from './levelingGuideStretch'

export { lastAtOrBefore, type LevelSpan }

/**
 * When a loadout at the cap gave way to a lower one: the latest of the four moments below; null when
 * nothing says. The cap is the one on the day of the stretch's start (50, 55 from Rulers of Kunark:
 * `levelCapOn`).
 *
 * A LOADOUT SWAP PRINTS NOTHING (owner's log, 2026-11-25: dings 10 then 2 in New Sebilis, no line
 * between), and THE CAP CAN STATE A PERCENT: on 2026-11-22 the owner dinged 50, farmed The Plane of
 * Hate 4 (Refined) for four hours on `(0.943%)` party lines, logged out, and dinged 29 on another
 * loadout the next evening. Splitting at the first stated percent, a minute after the 50 ding, filed
 * the night's motes at level 28 (owner, 2026-11-29: "i've been in hate at level 50?"). Each moment
 * below is no later than the swap, but the last login, which is late only by time on the lower
 * loadout before its ding:
 *   1. the first stated percent (a cap that printed none ends no earlier);
 *   2. the last login before the lower ding (a swap made at character select);
 *   3. one level back: summed backwards from the lower ding, the line where the stated percents pass
 *      100 is the cap's (the lower loadout earned at most one level before dinging);
 *   4. the last of the cap's own lines, with no percent.
 */
function splitFromCap(o: { t0: number; t1: number; snap: ProgressionSnap }): number | null {
  const { expTs, offlineEnd } = o.snap
  const stated = statedOf(o.snap)
  const { lo, hi } = linesIn(o.snap, o.t0, o.t1)
  const at: number[] = []
  for (let i = lo; i <= hi; i++) {
    if (stated(i) >= 0) {
      at.push(expTs[i])
      break
    }
  }
  const k = lastAtOrBefore(offlineEnd, o.t1 - 1)
  if (k >= 0 && offlineEnd[k] > o.t0) at.push(offlineEnd[k])
  let sum = 0
  for (let i = hi; i >= lo; i--) {
    sum += Math.max(0, stated(i))
    if (sum > 100) {
      at.push(expTs[i] + 1)
      break
    }
  }
  const capRun = sessionsOf(o.snap, o.t0, o.t1).flatMap((s) => s.runs.filter((x) => x.cap)).at(-1)
  if (capRun !== undefined) at.push(capRun.last + 1)
  return at.length === 0 ? null : Math.max(...at)
}

/**
 * A SILENT SWAP BETWEEN TWO LOADOUTS BELOW THE CAP (owner's Dec 5 night: ding 35 at 21:52 in The Lair
 * of the Splitpaw, kills to 22:11, the New Sebilis hub, back in Splitpaw at 22:53 on a level-25
 * loadout, ding 26 at 23:13; no line says when). Below the cap every line states a percent, and each
 * side of the swap earned less than one level of them, which bounds it:
 *   * summed forwards from the first ding, the line where the stated percents reach 100 is past the
 *     swap (the first loadout would have dinged), so the swap is before it;
 *   * summed backwards from the second ding, the line where they pass 100 is before the swap (the
 *     second loadout earned at most one level before dinging), so the swap is after it.
 * Inside the bounds the swap must show twice: at the longest pause between experience lines (a swap
 * stops the killing) and, within one line of it, at the best split of the percents per kill into
 * two groups (least squares on their logs: a loadout's level sets what a kill pays). The second
 * loadout runs from the first line after the pause. Null, the stretch at no known level, when the two
 * disagree (the owner's Aug 16 ding 24 to Aug 17 ding 45: the longest pause is a night's logout, the
 * percents change 1.5 hours before it, from Befallen at 1.9% a kill to The Estate of Unrest at
 * 0.05%), when the bounds cross (more than two levels of percents: a ding missing from the log), with
 * no line at all. A stretch with the cap's lines never gets here: a third loadout played in between (the
 * owner's Nov 29 ding 9 to Dec 1 ding 47 holds Plane of Hate 4 party lines with no percent: a level-50
 * loadout, which one swap would file at 9 or 46). Before 2026-12-06 every such stretch was left out, the
 * Dec 5 night's 40 kills at 25 with it.
 */
function swapBetween(o: { t0: number; t1: number; snap: ProgressionSnap }): number | null {
  const { expTs } = o.snap
  const stated = statedOf(o.snap)
  const { lo, hi } = linesIn(o.snap, o.t0, o.t1)
  if (hi < lo) return null
  const { jMin, jMax } = percentBounds(stated, lo, hi)
  if (jMin > jMax) return null
  const pause = (j: number): number => (j > hi ? o.t1 : expTs[j]) - (j === lo ? o.t0 : expTs[j - 1])
  let best = jMin
  for (let j = jMin + 1; j <= jMax; j++) if (pause(j) > pause(best)) best = j
  const shift = percentShift(stated, lo, hi, { from: Math.max(jMin, lo + 1), to: Math.min(jMax, hi) })
  if (shift === null || Math.abs(shift - best) > 1) return null
  return best > hi ? o.t1 : expTs[best]
}

/** The bounds on the second loadout's first line `j`, lo..hi + 1 (hi + 1: none before the ding): after
 *  the line where the stated percents summed back from the second ding pass 100, and no later than the
 *  one where they summed from the first ding reach 100. */
function percentBounds(stated: (i: number) => number, lo: number, hi: number): { jMin: number; jMax: number } {
  let jMin = lo
  let sum = 0
  for (let i = hi; i >= lo; i--) {
    sum += Math.max(0, stated(i))
    if (sum > 100) {
      jMin = i + 1
      break
    }
  }
  let jMax = hi + 1
  sum = 0
  for (let i = lo; i <= hi; i++) {
    sum += Math.max(0, stated(i))
    if (sum >= 100) {
      jMax = i
      break
    }
  }
  return { jMin, jMax }
}

/**
 * THE SILENT SWAP UP before a reincarnation: a reincarnation needs a level-50 loadout, so play after
 * a lower last ding (owner's log: 20 on Nov 7, then Hate 4 on Nov 8 and 11 before the Nov 12
 * reincarnation; 36 on Nov 23, then Permafrost Caverns - Group on Nov 24) was at the cap from the
 * swap on. A swap prints nothing (the trap at `splitFromCap`), so the swap is taken at the EARLIEST of:
 *   1. the first experience line with no stated percent (the cap's shape: a lower loadout states one);
 *   2. the first login after the ding (a swap made at character select);
 *   3. the line where the stated percents since the ding pass 100 (the lower loadout would have dinged).
 * None of them, and the stretch stays at the ding's level (it earned XP that fits it). Null at or
 * above the day's cap.
 */
function swapUpAt(o: { t0: number; t1: number; level: number; snap: ProgressionSnap }): number | null {
  if (o.level >= levelCapOn(o.t0)) return null
  const { expTs, expFlag, expPct, offlineEnd } = o.snap
  const at: number[] = []
  let sum = 0
  for (let i = lastAtOrBefore(expTs, o.t0) + 1; i < expTs.length && expTs[i] < o.t1; i++) {
    const stated = (expFlag[i] & 1) === 0 && expPct[i] >= 0
    sum += stated ? expPct[i] : 0
    if (!stated || sum > 100) {
      at.push(expTs[i])
      break
    }
  }
  const k = lastAtOrBefore(offlineEnd, o.t0) + 1
  if (k < offlineEnd.length && offlineEnd[k] < o.t1) at.push(offlineEnd[k])
  return at.length === 0 ? null : Math.min(...at)
}

/** A moment whose level the log states: before it, and from it on. */
interface Moment {
  ts: number
  /** null: a reincarnation, made at a cap the log need not name */
  before: number | null
  after: number
  /** a ding's level */
  ding?: number
  who?: boolean
}

/** How long a `/who` can still state the level before a ding (the owner's log: 10, 10 and 16 s). */
const WHO_LAG_MS = 30_000

/** Every moment in time order, less the `/who` rows that lag a ding. */
function momentsOf(dings: readonly LevelEvent[], reinc: readonly number[], snap: ProgressionSnap): Moment[] {
  const levels = snap.selfWhoLevel ?? []
  const lags = (ts: number, level: number): boolean => dings.some((d) => d.level === level + 1 && ts >= d.ts && ts - d.ts <= WHO_LAG_MS)
  return [
    ...reinc.map((ts): Moment => ({ ts, before: null, after: 1 })),
    ...dings.map((d): Moment => ({ ts: d.ts, before: d.level - 1, after: d.level, ding: d.level })),
    ...(snap.selfWhoTs ?? []).flatMap((ts, i): Moment[] => (lags(ts, levels[i]) ? [] : [{ ts, before: levels[i], after: levels[i], who: true }]))
  ].sort((a, b) => a.ts - b.ts)
}

type CapAt = (t: number) => number | null

/** The cap a line with no percent was earned at: 50 before Rulers of Kunark; after it 55, once a ding or
 *  a /who has shown the character there; else null (nothing says which). */
function capAtOf(moments: readonly Moment[]): CapAt {
  return (t) => {
    const cap = levelCapOn(t)
    return cap === levelCapOn(0) || moments.some((m) => m.ts <= t && m.after >= cap) ? cap : null
  }
}

/** The most the percents of one level add up to: lines round, and a ding's last line overshoots. */
const ONE_LEVEL = 110

/** For each moment, the level N of the ding pair N to N+1 it lies in when all its stated percents are one
 *  loadout's (rule 2 at the top): they add up to one level, and no /who inside names a third loadout. */
function oneLoadout(moments: readonly Moment[], snap: ProgressionSnap): (number | null)[] {
  const out: (number | null)[] = moments.map(() => null)
  const firm = moments.flatMap((m, i) => (m.who === true ? [] : [i]))
  firm.forEach((i, k) => {
    const j = firm.at(k + 1)
    const from = moments[i]
    const to = j === undefined ? undefined : moments[j]
    if (j === undefined || to?.ding === undefined || from.ding === undefined || to.ding !== from.ding + 1) return
    const inside = moments.slice(i + 1, j)
    const named = inside.every((m) => m.after === from.ding || m.after >= levelCapOn(m.ts))
    if (named && statedSum(snap, from.ts, to.ts) <= ONE_LEVEL) out.fill(from.ding, i, j)
  })
  return out
}

/** Two dings below the cap with a `/who` between: `swapBetween` reads the whole stretch, since a /who in
 *  the pause leaves too little on either side of it to place the swap (the Dec 5 night: ding 35, a /who at
 *  25 in the pause, ding 26). Null unless every /who agrees with the swap found. */
function swapPastWho(inside: readonly Moment[], from: Moment, to: Moment, snap: ProgressionSnap): LevelSpan[] | null {
  const level = to.before
  if (inside.length === 0 || level === null || from.after >= levelCapOn(from.ts) || holdsCapLines(sessionsOf(snap, from.ts, to.ts))) return null
  const s = swapBetween({ t0: from.ts, t1: to.ts, snap })
  if (s === null) return null
  const lastLine = snap.expTs[lastAtOrBefore(snap.expTs, s - 1)] ?? from.ts
  if (!inside.every((m) => (m.after === from.after && m.ts <= s) || (m.after === level && m.ts >= lastLine))) return null
  const at = Math.min(s, ...inside.filter((m) => m.after === level).map((m) => m.ts))
  return [{ t0: from.ts, t1: at, level: from.after }, { t0: at, t1: to.ts, level }]
}

interface Stretch {
  a: Moment
  b: Moment
  /** `oneLoadout` */
  one: number | null
  snap: ProgressionSnap
  capAt: CapAt
}

/** The stretch from `a` to the reincarnation `b`: at the cap from a swap up on (left out after Rulers of
 *  Kunark, when nothing says whether the loadout stood at 50 or 55). */
function toReincarnation({ a, b, snap, capAt }: Stretch): LevelSpan[] {
  const s = swapUpAt({ t0: a.ts, t1: b.ts, level: a.after, snap })
  if (s === null) return [{ t0: a.ts, t1: b.ts, level: a.after }]
  const sessions = sessionsOf(snap, s, b.ts)
  const cap = levelCapOn(s) === levelCapOn(0) || holdsCapLines(sessions) ? capAt(s) : null
  return [{ t0: a.ts, t1: s, level: a.after }, ...(cap === null ? [] : [{ t0: s, t1: b.ts, level: cap }])]
}

/** Both ends at one level: it holds between them, but for the cap's lines and, past one level of percents,
 *  every session that touches neither end. */
function sameEnds({ a, b, snap, capAt }: Stretch, level: number): LevelSpan[] {
  const sessions = sessionsOf(snap, a.ts, b.ts)
  if (level >= levelCapOn(a.ts) || (sessions.length === 1 && !holdsCapLines(sessions))) return [{ t0: a.ts, t1: b.ts, level }]
  const mid = statedSum(snap, a.ts, b.ts) <= ONE_LEVEL ? level : null
  return fileParts(sessions, { first: level, last: level, mid, idle: level, cap: capAt, ends: { from: level, to: level } })
}

/** The two ends at different levels: a loadout swap somewhere between. */
function swapped({ a, b, snap, capAt }: Stretch, to: number): LevelSpan[] {
  const o = { t0: a.ts, t1: b.ts, snap }
  if (a.after >= levelCapOn(a.ts)) {
    const s = splitFromCap(o)
    if (s === null) return []
    const before = fileParts(sessionsOf(snap, a.ts, s), { first: a.after, last: null, mid: null, idle: a.after, cap: capAt, ends: { from: a.after, to: null } })
    return [...before, { t0: s, t1: b.ts, level: to }]
  }
  const sessions = sessionsOf(snap, a.ts, b.ts)
  if (holdsCapLines(sessions)) return fileParts(sessions, { first: a.after, last: to, mid: null, idle: null, cap: capAt, ends: { from: a.after, to } })
  const s = swapBetween(o)
  // no one swap fits: a login between still leaves each end its own session
  if (s === null) return sessions.length === 1 ? [] : fileParts(sessions, { first: a.after, last: to, mid: null, idle: null, cap: capAt, ends: { from: a.after, to } })
  return [{ t0: a.ts, t1: s, level: a.after }, { t0: s, t1: b.ts, level: to }]
}

function between(o: Stretch): LevelSpan[] {
  const { a, b, one, snap, capAt } = o
  if (b.before === null) return toReincarnation(o)
  const sessions = sessionsOf(snap, a.ts, b.ts)
  // two /who rows of one session that agree: nobody swapped twice between them
  if (one !== null && !(a.after === b.before && sessions.length === 1 && a.after !== one)) {
    return fileParts(sessions, { first: one, last: one, mid: one, idle: a.after === b.before ? a.after : null, cap: capAt, ends: { from: a.after, to: b.before } })
  }
  return a.after === b.before ? sameEnds(o, a.after) : swapped(o, b.before)
}

/** The cap's lines, more than an odd few, on a loadout last known to be below the cap. */
const capBelowCap = ({ runs }: Session, level: number): boolean => runs.some((r) => r.cap && r.n > ODD_LINES && level < levelCapOn(r.first))

/** Whether the log up to its last known moment shows a second loadout: a level that does not follow from the
 *  one before it, a reincarnation (made at the cap) from below 50, or the cap's lines below the cap. */
function swapSeen(moments: readonly Moment[], snap: ProgressionSnap): boolean {
  return moments.slice(1).some((b, i) => {
    const a = moments[i]
    if (b.before === null ? a.after < levelCapOn(0) : b.before !== a.after) return true
    return sessionsOf(snap, a.ts, b.ts).some((s) => capBelowCap(s, a.after))
  })
}

/** The first session after the last known moment that shows a second loadout, or -1: the cap's lines below
 *  the cap; more than one level of percents with no ding; or percents per kill that changed `SHIFT` times
 *  over since the moment, logins between or not (the owner's 433 one-loadout ding pairs: 5 do, and the next
 *  ding puts such a session back). At the cap itself nothing can show one. */
function tailSwap(sessions: readonly Session[], level: number, snap: ProgressionSnap): number {
  const t0 = sessions.find((s) => level < levelCapOn(s.t0))?.t0
  if (t0 === undefined) return -1
  return sessions.findIndex((s) => {
    if (s.t1 <= t0) return false
    const { lo, hi } = linesIn(snap, t0, s.t1)
    return capBelowCap(s, level) || statedSum(snap, t0, s.t1) > ONE_LEVEL || !steady(snap, lo, hi)
  })
}

/** The play after the last known moment (the top of this file). */
function afterLast(moments: readonly Moment[], last: Moment, snap: ProgressionSnap, capAt: CapAt): LevelSpan[] {
  const level = last.after
  const sessions = sessionsOf(snap, last.ts, Infinity)
  const k = swapSeen(moments, snap) ? 0 : tailSwap(sessions, level, snap)
  if (k < 0) return [{ t0: last.ts, t1: Infinity, level }]
  const own = k === 0 ? level : null
  // from the sign on, the cap's lines still say the cap
  const rest = fileParts(sessions.slice(k), { first: own, last: null, mid: null, idle: null, cap: capAt, ends: { from: own, to: null } })
  return k === 0 ? rest : [{ t0: last.ts, t1: sessions[k].t0, level }, ...rest]
}

/** The level the player was at, stretch by stretch; time at no known level is absent. */
export function levelSpans(dings: readonly LevelEvent[], reinc: readonly number[], snap: ProgressionSnap): LevelSpan[] {
  const moments = momentsOf(dings, reinc, snap)
  const first = moments.at(0)
  const last = moments.at(-1)
  if (first === undefined || last === undefined || moments.length === reinc.length) return []
  const capAt = capAtOf(moments)
  const one = oneLoadout(moments, snap)
  const unknown = { first: null, last: null, mid: null, idle: null, cap: capAt, ends: { from: null, to: null } }
  const out = first.before === null || first.before < 1 ? [] : fileParts(sessionsOf(snap, -Infinity, first.ts), { ...unknown, last: first.before, ends: { from: null, to: first.before } })
  for (let i = 0; i + 1 < moments.length; i++) {
    const j = moments.findIndex((m, k) => k > i && m.who !== true)
    const past = moments[i].who === true || j < 0 || one[i] !== null ? null : swapPastWho(moments.slice(i + 1, j), moments[i], moments[j], snap)
    out.push(...(past ?? between({ a: moments[i], b: moments[i + 1], one: one[i], snap, capAt })))
    if (past !== null) i = j - 1
  }
  return [...out, ...afterLast(moments, last, snap, capAt)].filter((s) => s.t1 > s.t0 && s.level >= 1)
}

/** The level at an instant, over spans in time order. */
export function levelLookup(spans: readonly LevelSpan[]): (t: number) => number | null {
  const starts = spans.map((s) => s.t0)
  return (t) => {
    const s = spans[lastAtOrBefore(starts, t)]
    return s !== undefined && t < s.t1 ? s.level : null
  }
}

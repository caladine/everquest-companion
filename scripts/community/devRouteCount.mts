// devRouteCount.mts — the developer route's running total, FORWARD ONLY (owner, 2026-12-28: "We should
// only be doing forward / delta. We should not be calculating again and again my old paths"). Pure: the
// files are devRouteState.mts's.
//
// PLAY ALREADY COUNTED IS FINAL. The total is kept with the moment it reaches (`countedTo`); a run adds
// what the log holds after it and never works out an older hour again.
//
// WHERE A COUNT STOPS: at a SETTLED moment, the last ding, reincarnation or own `/who` row with a minute
// of log after it (`SETTLE_MS`: a kill's own lines can land half a minute apart). Up to there both ends of
// every stretch are known, so its levels are (src/shared/levelingGuideSpans.ts). What comes after is
// PENDING: no line has said its level yet. It is counted once, when the next such moment comes.
//
// ONE RUN OR MANY, THE SAME TOTAL. A run steps from settled moment to settled moment, each step read from
// the log as it stood `SETTLE_MS` after it. So a step sees the same lines whichever day it is run, and a
// run over a week adds the same numbers as seven daily runs (tests/devRouteCount.test.mts).
//
// A RECOUNT (`from` nothing) reads the whole log at once, as My log does, up to the last settled moment.

import { guideFromLog, lastAtOrBefore } from '../../src/shared/levelingGuideLog'
import { playerCrawls } from '../../src/shared/levelingGuideClimbs'
import { reincarnations } from '../../src/shared/reincarnationClimbs'
import type { GoldRow, LevelRow, MoteRow } from '../../src/shared/levelingGuide'
import type { ProgressionSnap } from '../../src/shared/progressionTypes'
import type { JoinedLog } from './devRouteLib.mjs'

/** THE CORE FORMULA'S NUMBER. Raise it when a change to the guide's level, hour, coin or mote rules makes
 *  the counted play wrong: the next run then says so and counts everything again (dev-route.mts). */
export const ROUTE_RULES = 1

/** Log needed after a moment before it is settled. */
export const SETTLE_MS = 60_000

/** The running total: exact sums, one row per zone, level and side. */
export interface RouteTotal {
  rules: number
  /** the log's first instant */
  from: number
  /** every ding up to here, and all play before here, is counted */
  countedTo: number
  /** active hours counted at no known level: in no row */
  unknownHours: number
  levels: LevelRow[]
  gold: GoldRow[]
  motes: MoteRow[]
  /** [zone, runs, minutes in all] */
  dc: [string, number, number][]
}

export interface RouteRows {
  levels: LevelRow[]
  gold: GoldRow[]
  motes: MoteRow[]
  /** [zone, runs, average minutes per run] */
  dc: [string, number, number][]
}

// ---- the log as it stood at an instant ---------------------------------------------------------

/** The columns the guide reads, by the one that holds their time. */
const COLUMNS: readonly (readonly (keyof ProgressionSnap)[])[] = [
  ['expTs', 'expPct', 'expFlag'],
  ['killTs', 'killZone', 'killCredit', 'killName', 'killExpPct', 'killExpFlag', 'killConLevel'],
  ['witnessTs'],
  ['lootTs'],
  ['zoneStart', 'zoneEnd', 'zoneName'],
  // a logout is known only from the login that ends it
  ['offlineEnd', 'offlineStart', 'offlineCamped'],
  ['levelTs', 'levelValue'],
  ['aaGainTs', 'aaGainAmount'],
  ['coinTs', 'coinCopper', 'coinSold'],
  ['deathTs', 'deathKiller'],
  ['crawlTs'],
  ['tokenTs', 'tokenStep'],
  ['selfWhoTs', 'selfWhoLevel']
]

/** The joined log with every line after `t` taken off. */
export function logAt(log: JoinedLog, t: number): JoinedLog {
  const cols: Record<string, unknown> = {}
  for (const group of COLUMNS) {
    const lead = log.snap[group[0]] as number[] | undefined
    if (lead === undefined) continue
    const n = lastAtOrBefore(lead, t) + 1
    for (const c of group) {
      const col = log.snap[c] as unknown[] | undefined
      if (col !== undefined) cols[c] = col.slice(0, n)
    }
  }
  const ends = cols.zoneEnd as number[]
  // the stay under way at `t` was still open
  if ((ends.at(-1) ?? 0) > t) ends[ends.length - 1] = 0
  return {
    snap: { ...log.snap, ...cols, lastTs: Math.min(log.snap.lastTs, t) },
    leveling: { ...log.leveling, levels: log.leveling.levels.filter((d) => d.ts <= t), aaSpends: log.leveling.aaSpends.filter((s) => s.ts <= t) },
    loot: log.loot.filter((e) => e.ts <= t)
  }
}

// ---- counting ----------------------------------------------------------------------------------

/** What the log holds from `from` to `to`, each thing once (`GuideLogInput.count`), at base rate as My log. */
export function countSpan(log: JoinedLog, from: number, to: number): RouteTotal {
  const { snap, leveling, loot } = log
  const g = guideFromLog({ snap, dings: leveling.levels, spends: leveling.aaSpends, loot, rate: 'base', count: { from, to } })
  const crawls = playerCrawls({ ...snap, crawlTs: (snap.crawlTs ?? []).filter((t) => t >= from && t < to) }, loot).rows
  return {
    rules: ROUTE_RULES,
    from: Math.min(snap.expTs[0] ?? Infinity, snap.zoneStart[0] ?? Infinity),
    countedTo: to,
    unknownHours: g.unknownHours,
    levels: [...g.data.levels],
    gold: [...g.data.gold],
    motes: [...g.data.motes],
    dc: crawls.map(([zone, runs, avg]) => [zone, runs, runs * avg])
  }
}

/** Rows added up by their key, in the order first seen: `old`'s rows never move. */
function addRows<T extends readonly unknown[]>(old: readonly T[], more: readonly T[], keys: readonly number[], sums: readonly number[]): T[] {
  const keyOf = (r: T): string => keys.map((k) => String(r[k])).join('|')
  const out = new Map(old.map((r) => [keyOf(r), [...r] as unknown[]]))
  for (const r of more) {
    const k = keyOf(r)
    const row = out.get(k)
    if (row === undefined) out.set(k, [...r])
    else for (const i of sums) row[i] = (row[i] as number) + (r[i] as number)
  }
  return [...out.values()] as unknown as T[]
}

/** Two spans' totals as one; `b` follows `a`. */
export function addTotals(a: RouteTotal, b: RouteTotal): RouteTotal {
  return {
    rules: a.rules,
    from: Math.min(a.from, b.from),
    countedTo: b.countedTo,
    unknownHours: a.unknownHours + b.unknownHours,
    levels: addRows(a.levels, b.levels, [0, 1, 2], [3, 4]),
    gold: addRows(a.gold, b.gold, [0, 1, 2], [3, 4, 5]),
    motes: addRows(a.motes, b.motes, [0, 1, 3], [2]),
    dc: addRows(a.dc, b.dc, [0], [1, 2])
  }
}

/** The settled moments after `from`, in time order. */
export function settledMoments({ snap, leveling }: JoinedLog, from: number): number[] {
  const all = [...leveling.levels.map((d) => d.ts), ...reincarnations(leveling.levels, leveling.aaSpends).map((r) => r.ts), ...(snap.selfWhoTs ?? [])]
  return [...new Set(all)].filter((t) => t > from && t + SETTLE_MS <= snap.lastTs).sort((a, b) => a - b)
}

/** The total carried on to the log's last settled moment; with no total, the whole log counted at once. */
export function countOn(log: JoinedLog, total: RouteTotal | null): RouteTotal {
  const moments = settledMoments(log, total?.countedTo ?? -Infinity)
  if (total === null) {
    const last = moments.at(-1)
    if (last === undefined) throw new Error('no ding, reincarnation or /who in the logs: nothing says a level')
    return countSpan(log, -Infinity, last)
  }
  if (Math.min(log.snap.expTs[0] ?? Infinity, log.snap.zoneStart[0] ?? Infinity) > total.countedTo) throw new Error('the logs begin after the counted play ends: pass the archives too')
  return moments.reduce((sum, t) => addTotals(sum, countSpan(logAt(log, t + SETTLE_MS), sum.countedTo, t)), total)
}

/** The active hours after the last settled moment: not counted yet. */
export const pendingHours = (log: JoinedLog, total: RouteTotal): number => {
  const g = countSpan(log, total.countedTo, Infinity)
  return g.unknownHours + g.gold.reduce((a, r) => a + r[3], 0)
}

// ---- the file's rows ---------------------------------------------------------------------------

const round = (n: number, d: number): number => Math.round(n * 10 ** d) / 10 ** d

/** The total as the committed file holds it: rounded, rows with no time dropped. */
export function rowsOf(t: RouteTotal): RouteRows {
  return {
    levels: t.levels.filter((r) => r[4] > 0).map(([zone, ding, mode, lv, h]) => [zone, ding, mode, round(lv, 3), round(h, 3)]),
    gold: t.gold.filter((r) => r[3] > 0).map(([zone, lv, mode, h, coin, kept]) => [zone, lv, mode, round(h, 3), round(coin, 1), round(kept, 1)]),
    motes: t.motes,
    dc: t.dc.map(([zone, runs, minutes]) => [zone, runs, round(minutes / runs, 1)])
  }
}

type Cells = readonly (string | number | undefined)[]

function lost(name: string, [before, after]: readonly [readonly Cells[], readonly Cells[]], keys: readonly number[], sums: readonly number[]): string[] {
  const keyOf = (r: Cells): string => keys.map((k) => String(r[k])).join(' ')
  const now = new Map(after.map((r) => [keyOf(r), r]))
  return before.flatMap((r) => {
    const n = now.get(keyOf(r))
    if (n === undefined) return [`${name} ${keyOf(r)}: gone`]
    return sums.filter((i) => Number(n[i]) < Number(r[i])).map((i) => `${name} ${keyOf(r)}: ${String(r[i])} is now ${String(n[i])}`)
  })
}

/** Every row of `before` that `after` lacks or holds less of: counted play that would be taken back. */
export function lostRows(before: RouteRows, after: RouteRows): string[] {
  return [
    ...lost('levels', [before.levels, after.levels], [0, 1, 2], [3, 4]),
    ...lost('gold', [before.gold, after.gold], [0, 1, 2], [3, 4, 5]),
    ...lost('motes', [before.motes, after.motes], [0, 1, 3], [2]),
    ...lost('crawls', [before.dc, after.dc], [0], [1])
  ]
}

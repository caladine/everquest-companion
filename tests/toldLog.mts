// toldLog.mts — a synthetic play log for the Leveling guide's tests: what was played, the dings, your own /who rows
// and the logins, as the folded columns the guide reads. `until` cuts the log there, as a file read earlier would end.

import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { LevelEvent } from '../src/shared/types'

/** A moment in December 2026, local time. */
export const at = (day: number, h: number, mi = 0): number => new Date(2026, 11, day, h, mi).getTime()

export interface Play {
  zone: string
  from: number
  /** experience lines, one a minute, each a kill */
  n: number
  /** the percent each states; null: none, the cap's shape */
  pct: number | null
}

export interface Told {
  play: Play[]
  dings: [number, number][]
  who?: [number, number][]
  /** [logout, login] */
  logins?: [number, number][]
  /** end the log here */
  until?: number
}

/** The progression snapshot the engine folds from it. */
export function snapOf({ play, who = [], logins = [], until = Infinity }: Told): ProgressionSnap {
  const lines = play.flatMap((p) => Array.from({ length: p.n }, (_v, i) => ({ ts: p.from + i * 60_000, pct: p.pct }))).filter((x) => x.ts <= until)
  const ts = lines.map((x) => x.ts)
  const zones = play.filter((p) => p.from <= until)
  const seen = who.filter((w) => w[0] <= until)
  const off = logins.filter((l) => l[1] <= until)
  return {
    expTs: ts,
    expPct: lines.map((x) => x.pct ?? -1),
    expFlag: lines.map((x) => (x.pct === null ? 1 : 0)),
    killTs: ts,
    killZone: ts.map(() => 0),
    killCredit: ts.map(() => 0),
    witnessTs: [],
    recentKills: [],
    lootTs: [],
    zoneStart: zones.map((p) => p.from - 1000),
    zoneEnd: zones.map((_p, i) => (zones[i + 1] ? zones[i + 1].from - 1000 : 0)),
    zoneName: zones.map((p) => p.zone),
    offlineStart: off.map((l) => l[0]),
    offlineEnd: off.map((l) => l[1]),
    offlineCamped: off.map(() => 1),
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    selfWhoTs: seen.map((w) => w[0]),
    selfWhoLevel: seen.map((w) => w[1]),
    lastTs: ts.at(-1) ?? 0,
    windowStart: 0,
    dropped: 0
  }
}

export const dingsOf = (o: Told): LevelEvent[] => o.dings.filter((d) => d[0] <= (o.until ?? Infinity)).map(([ts, level]) => ({ ts, level }))

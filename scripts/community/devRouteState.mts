// devRouteState.mts — the developer route's files: the kept total (`route.json` in dev-route.mts's cache
// folder, outside the repo) and the committed JSON drawn from it.
//
// A RUN THAT DIES HALFWAY LOSES NOTHING. Each file is written beside itself and renamed over, so neither is
// ever half a file. The total goes first: dying between the two leaves the committed file one run behind,
// and the next run draws it again from the total, adding nothing twice.
//
// COUNTED PLAY IS NEVER TAKEN BACK. Before either file is written the new rows are held against the ones in
// the committed file. One that would shrink or go stops the run, unless a recount was asked for (`--full`).

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { lostRows, rowsOf, type RouteRows, type RouteTotal } from './devRouteCount.mjs'

const day = (ts: number): string => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function writeWhole(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.tmp`, text)
  renameSync(`${path}.tmp`, path)
}

export const totalPath = (cache: string): string => join(cache, 'route.json')

/** The kept total, or null when there is none. One that cannot be read is an error: it is never taken for none. */
export function readTotal(cache: string): RouteTotal | null {
  const path = totalPath(cache)
  if (!existsSync(path)) return null
  const t = JSON.parse(readFileSync(path, 'utf8')) as Partial<RouteTotal>
  const rows = [t.levels, t.gold, t.motes, t.dc].every((x) => Array.isArray(x))
  if (!rows || ![t.rules, t.from, t.countedTo, t.unknownHours].every((n) => typeof n === 'number')) throw new Error(`${path} is not a route total`)
  return t as RouteTotal
}

/** The committed file's text: final rates only, no character name, no date but the span. */
export function routeText(total: RouteTotal): string {
  const rows = rowsOf(total)
  const about = `Developer route: final per-level rates from the developer's own play, ${day(total.from)} to ${day(total.countedTo)}, computed by the app's own Leveling guide code (scripts/community/dev-route.mts). Levels are base rate (reincarnation penalty and XP events divided out). levels:[zone, ding level, S|G, levels, active hours]; gold:[zone, level, S|G, active hours, pp coin+auto-sold, pp kept loot at its merchant sale, else best vendor]; motes:[zone, level, Major Potential looted, S|G (absent: no split, All only)]; dc:[zone, runs, avg minutes per run].`
  const parts = (['levels', 'gold', 'motes', 'dc'] as const).map((k) => `,\n  "${k}": [\n${rows[k].map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`)
  return `{\n  "about": ${JSON.stringify(about)}${parts.join('')}\n}\n`
}

/** Writes the total and the committed file. Counted rows that would shrink are returned when `recount`
 *  allows it; else nothing is written and they are the error. */
export function saveRoute(o: { cache: string; out: string; total: RouteTotal; recount: boolean }): string[] {
  const lost = existsSync(o.out) ? lostRows(JSON.parse(readFileSync(o.out, 'utf8')) as RouteRows, rowsOf(o.total)) : []
  if (lost.length > 0 && !o.recount) {
    throw new Error(`nothing written: ${String(lost.length)} counted rows would shrink or go. Only a recount on purpose (--full) may do that.\n  ${lost.slice(0, 20).join('\n  ')}`)
  }
  writeWhole(totalPath(o.cache), `${JSON.stringify(o.total)}\n`)
  writeWhole(o.out, routeText(o.total))
  return lost
}

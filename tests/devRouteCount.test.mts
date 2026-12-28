// devRouteCount.test.mts — the developer's route counts forward only (scripts/community/devRouteCount.mts,
// devRouteState.mts; owner, 2026-12-28: "We should only be doing forward / delta. We should not be calculating
// again and again my old paths"): counted rows never shrink or move, a run over days equals daily runs, an open
// stretch is counted once, and a run that would take a counted row back writes nothing. Synthetic lines.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { countOn, lostRows, pendingHours, rowsOf, type RouteTotal } from '../scripts/community/devRouteCount.mjs'
import type { JoinedLog } from '../scripts/community/devRouteLib.mjs'
import { readTotal, routeText, saveRoute, totalPath } from '../scripts/community/devRouteState.mjs'
import type { LootEvent } from '../src/shared/types'
import { at, dingsOf, snapOf, type Told } from './toldLog.mts'

// A ding to 49, evenings on the 55 loadout, another loadout's dings, then the 55 again: the owner's Dec 14 to 26 shape.
const week: Told = {
  play: [
    { zone: 'The Plane of Fear', from: at(14, 19, 10), n: 31, pct: 3 },
    { zone: 'Chardok', from: at(15, 20, 5), n: 61, pct: null },
    { zone: "Karnor's Castle", from: at(18, 20, 5), n: 91, pct: null },
    { zone: 'Befallen', from: at(23, 21, 5), n: 12, pct: 5 },
    { zone: 'Befallen', from: at(23, 21, 18), n: 20, pct: 5 },
    { zone: 'Chardok', from: at(24, 10, 5), n: 31, pct: null },
    { zone: 'Befallen', from: at(26, 16, 5), n: 11, pct: 5 },
    { zone: 'Unrest', from: at(27, 16, 5), n: 11, pct: 5 }
  ],
  dings: [
    [at(9, 1), 55],
    [at(14, 19, 9), 48],
    [at(14, 19, 45), 49],
    [at(23, 21, 17), 13],
    [at(23, 21, 38), 14],
    [at(26, 16, 16), 15]
  ],
  who: [
    [at(15, 20), 55],
    [at(24, 11), 55]
  ],
  logins: [
    [at(9, 2), at(14, 19)],
    [at(14, 20), at(15, 20)],
    [at(15, 22), at(18, 20)],
    [at(18, 22), at(23, 21)],
    [at(23, 22), at(24, 10)],
    [at(24, 12), at(26, 16)],
    [at(26, 18), at(27, 16)]
  ]
}
const motes: LootEvent[] = [at(15, 20, 30), at(18, 21), at(24, 10, 20)].map((ts) => ({ ts, item: 'Mote of Major Potential' }))

/** The joined log as it stood at `until`. */
function logOf(until: number): JoinedLog {
  const told = { ...week, until }
  const snap = snapOf(told)
  // the last line read, whatever it says
  snap.lastTs = until
  return { snap, leveling: { levels: dingsOf(told), aaGains: [], aaSpends: [], aaPotions: [] }, loot: motes.filter((m) => m.ts <= until) }
}
const nights = [15, 16, 17, 18, 19, 23, 24, 25, 26, 27].map((d) => at(d, 23, 50))
const NOW = at(27, 23, 50)

test('each day added keeps every counted row: none lower, none gone, none moved to another level', () => {
  let total = countOn(logOf(nights[0]), null)
  for (const night of nights.slice(1)) {
    const next = countOn(logOf(night), total)
    assert.deepEqual(lostRows(rowsOf(total), rowsOf(next)), [])
    total = next
  }
  // the evenings after the ding to 49 were on the 55 loadout
  assert.ok(!rowsOf(total).gold.some((g) => g[1] === 49 && g[0] !== 'The Plane of Fear'))
  assert.equal(rowsOf(total).gold.find((g) => g[0] === "Karnor's Castle")?.[1], 55)
})

test('one run over the week adds the same numbers as a run every night', () => {
  const start = countOn(logOf(nights[0]), null)
  const daily = nights.slice(1).reduce((t: RouteTotal, night) => countOn(logOf(night), t), start)
  assert.deepEqual(countOn(logOf(NOW), start), daily)
})

test('play whose level no line has said yet is pending, and is counted exactly once when one does', () => {
  const chardok = (t: RouteTotal): number => rowsOf(t).gold.filter((g) => g[0] === 'Unrest').reduce((a, g) => a + g[3], 0)
  const total = countOn(logOf(NOW), null)
  assert.equal(chardok(total), 0)
  assert.ok(pendingHours(logOf(NOW), total) > 0.16)
  // the next day's ding says it was at 15
  const later = { ...logOf(NOW), leveling: { ...logOf(NOW).leveling, levels: [...dingsOf(week), { ts: at(27, 16, 17), level: 16 }] } }
  const once = countOn(later, total)
  assert.ok(Math.abs(chardok(once) - 10 / 60) < 0.001)
  assert.deepEqual(countOn(later, once), once, 'a second run adds nothing')
  assert.equal(pendingHours(later, once), 0)
})

test('evenings My log files at the last ding because no swap was ever seen stay pending, then are counted once', () => {
  const told: Told = {
    play: [19, 20, 21, 22].map((d) => ({ zone: 'Unrest', from: at(d, 18, 1), n: 16, pct: 1 })),
    dings: [[at(19, 17), 29], [at(20, 18), 30]],
    logins: [19, 20, 21].map((d) => [at(d, 19), at(d + 1, 18)])
  }
  const joined = (o: Told): JoinedLog => ({ snap: { ...snapOf(o), lastTs: at(22, 23) }, leveling: { levels: dingsOf(o), aaGains: [], aaSpends: [], aaPotions: [] }, loot: [] })
  const hours = (t: RouteTotal): number => t.gold.reduce((a, g) => a + g[3], 0)
  const total = countOn(joined(told), null)
  assert.equal(total.countedTo, at(20, 18))
  const before = hours(total)
  assert.ok(Math.abs(before - 0.25) < 1e-9, 'only the evening before the ding')
  assert.deepEqual(countOn(joined(told), total), total, 'another run adds nothing')
  assert.ok(Math.abs(pendingHours(joined(told), total) - 0.75) < 1e-9)
  const next = joined({ ...told, dings: [...told.dings, [at(22, 18, 17), 31]] })
  assert.ok(Math.abs(hours(countOn(next, total)) - before - 0.75) < 1e-9)
  assert.equal(pendingHours(next, countOn(next, total)), 0)
})

test('a moment is settled only once the log runs a minute past it', () => {
  const ding = at(23, 21, 17)
  assert.ok(countOn(logOf(ding + 30_000), null).countedTo < ding)
  assert.equal(countOn(logOf(ding + 60_000), null).countedTo, ding)
})

test('logs that begin after the counted play are refused', () => {
  const total = countOn(logOf(nights[0]), null)
  const log = logOf(NOW)
  log.snap.expTs = log.snap.expTs.filter((t) => t > at(20, 0))
  log.snap.zoneStart = log.snap.zoneStart.filter((t) => t > at(20, 0))
  assert.throws(() => countOn(log, total), /pass the archives/)
})

function inFolder(run: (cache: string, out: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-dev-route-'))
  try {
    run(join(dir, 'cache'), join(dir, 'route.json'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a run that would take back a counted row writes neither file; a recount on purpose may', () => {
  inFolder((cache, out) => {
    const total = countOn(logOf(NOW), null)
    saveRoute({ cache, out, total, recount: false })
    const files = [readFileSync(out, 'utf8'), readFileSync(totalPath(cache), 'utf8')]
    const less = { ...total, gold: total.gold.map((g, i) => (i === 0 ? ([g[0], g[1], g[2], g[3] / 2, g[4], g[5]] as const) : g)).map((g) => [...g] as typeof g) }
    const gone = { ...total, motes: total.motes.slice(1) }
    for (const t of [less, gone] as RouteTotal[]) {
      assert.throws(() => saveRoute({ cache, out, total: t, recount: false }), /nothing written/)
      assert.deepEqual([readFileSync(out, 'utf8'), readFileSync(totalPath(cache), 'utf8')], files)
    }
    assert.equal(saveRoute({ cache, out, total: gone as RouteTotal, recount: true }).length, 1)
  })
})

test('a run that died between its two files, or in the middle of one, is made good by the next', () => {
  inFolder((cache, out) => {
    const start = countOn(logOf(nights[0]), null)
    saveRoute({ cache, out, total: start, recount: false })
    const old = readFileSync(out, 'utf8')
    const total = countOn(logOf(NOW), readTotal(cache))
    saveRoute({ cache, out, total, recount: false })
    // the total was kept, the file was not: the next run finds nothing new and draws the file again
    writeFileSync(out, old)
    writeFileSync(`${totalPath(cache)}.tmp`, '{"levels":[[')
    const again = countOn(logOf(NOW), readTotal(cache))
    saveRoute({ cache, out, total: again, recount: false })
    assert.equal(readFileSync(out, 'utf8'), routeText(total))
    assert.deepEqual(readTotal(cache), total)
  })
})

test('a kept total that cannot be read is an error, never an empty one', () => {
  inFolder((cache, out) => {
    assert.equal(readTotal(cache), null)
    saveRoute({ cache, out, total: countOn(logOf(NOW), null), recount: false })
    writeFileSync(totalPath(cache), '{}')
    assert.throws(() => readTotal(cache), /not a route total/)
    assert.ok(existsSync(out))
  })
})

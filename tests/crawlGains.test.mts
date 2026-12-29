// What a Dungeon Crawl run gave (src/shared/crawlGains.ts) and which crawl pays the most motes (src/shared/crawlMotes.ts),
// owner, 2026-12-29. What belongs to a run is the engine's: crawl_kills_tests.rs.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gainRows, gainShortLines, gainedFragments, gainedMotes, gainedXp, keptNames, type CrawlGains } from '../src/shared/crawlGains'
import { crawlRunRows, lastCrawl, sortCrawlRunRows, type CrawlRun } from '../src/shared/crawlKills'
import { CHEST_PATCH_MS, RANKED_RUNS, crawlPlaces, sortCrawlPlaces } from '../src/shared/crawlMotes'
import { mergeCrawlKills } from '../src/shared/logArchive/mergeCrawlKills'

const MAJOR = 'Mote of Major Potential'
const MIN = 60_000
const NOW = CHEST_PATCH_MS + 30 * 86_400_000

function gains(motes: number, extra: Partial<CrawlGains> = {}): CrawlGains {
  return { potential: motes > 0 ? [{ n: MAJOR, c: motes }] : [], kept: 0, sold: 0, copper: 0, xpPct: 0, xpUnstated: 0, aa: 0, deaths: 0, ...extra }
}

let nth = 0
/** A finished run of `minutes`. */
function run(zone: string, minutes: number, g?: CrawlGains, doneTs = NOW + MIN * nth++): CrawlRun {
  return { zone, evidence: 'created', startTs: doneTs - minutes * MIN, doneTs, count: 1, you: 1, pet: 0, group: 0, guards: 0, other: 0, petsExcluded: 0, ...(g ? { gains: g } : {}) }
}

const coin = (copper: number): string => `${String(copper)}c`

test('motes and fragments are told apart, and worded by grade', () => {
  const g = gains(2, { potential: [{ n: 'Mote of Lesser Potential', c: 1 }, { n: MAJOR, c: 2 }, { n: 'Fragment of Major Potential', c: 4 }], kept: 5, sold: 9, copper: 12, xpPct: 84, aa: 2, deaths: 1 })
  assert.equal(gainedMotes(g), 3)
  assert.equal(gainedFragments(g), 4)
  assert.equal(gainRows(g, coin)[0].value, '3 (2 Major, 1 Lesser)')
  assert.deepEqual(gainShortLines(g, coin), ['3 motes · 4 fragments · 12c', 'XP 0.84 levels · 2 AA · 14 loot · 1 death'])
})

test('experience with no amount is never a zero', () => {
  assert.equal(gainedXp(gains(0, { xpPct: 150 })), '1.50 levels')
  assert.equal(gainedXp(gains(0, { xpPct: 150, xpUnstated: 2 })), 'at least 1.50 levels')
  assert.equal(gainedXp(gains(0, { xpUnstated: 2 })), 'unknown')
})

test('the kept loot names stop at a length, and say how many more', () => {
  const items = [{ n: 'Axe', c: 1 }, { n: 'Bone Chips', c: 6 }, { n: 'Cloak', c: 1 }]
  assert.equal(keptNames(gains(0, { items })), '6 Bone Chips, Axe, Cloak')
  assert.equal(keptNames(gains(0, { items }), 2), '6 Bone Chips, Axe, and 1 more')
})

test('a place is its runs together: motes over runs, and over their time', () => {
  const [row] = crawlPlaces([run('Befallen', 10, gains(1)), run('Befallen', 20, gains(4)), run('Befallen', 30, gains(4))]).rows
  assert.deepEqual([row.runs, row.motes, row.motesPerHour, row.grade, row.durationMs, row.few], [3, 3, 9, 'Major', 20 * MIN, false])
})

test('a place says its grade, and one grade can be counted alone', () => {
  const mixed = gains(0, { potential: [{ n: 'Mote of Infinitesimal Potential', c: 5 }, { n: MAJOR, c: 1 }, { n: 'Mote of Potential', c: 1 }] })
  const runs = [run('Befallen', 60, mixed)]
  const all = crawlPlaces(runs)
  assert.deepEqual([all.rows[0].motes, all.rows[0].grade, all.grades], [7, 'mostly Infinitesimal', ['Infinitesimal', 'Potential', 'Major']])
  assert.equal(crawlPlaces(runs, { grade: 'Major' }).rows[0].motesPerHour, 1)
})

test('zone and tier are places of their own', () => {
  const { rows } = crawlPlaces([run('Befallen', 10, gains(1)), run('Befallen 4 (Refined)', 10, gains(1))])
  assert.deepEqual(rows.map((r) => r.tier).sort(), ['Normal', 'Refined'])
})

test('a run whose gains are unknown is counted nowhere, and said', () => {
  const p = crawlPlaces([run('Befallen', 10, gains(2)), run('Befallen', 10)])
  assert.deepEqual([p.rows[0].runs, p.rows[0].motes, p.unknown], [1, 2, 1])
})

test('runs before the chest patch wait to be asked for, and never thin out the fragments', () => {
  const frags = gains(1, { potential: [{ n: MAJOR, c: 1 }, { n: 'Fragment of Major Potential', c: 4 }] })
  const runs = [run('Befallen', 10, gains(9), CHEST_PATCH_MS - 1), run('Kedge Keep', 10, gains(9), CHEST_PATCH_MS - 2), run('Befallen', 10, frags)]
  const now = crawlPlaces(runs)
  assert.deepEqual([now.rows.length, now.rows[0].motes, now.older], [1, 1, 2])
  const all = crawlPlaces(runs, { withOlder: true })
  const place = (zone: string) => all.rows.find((r) => r.zone === zone)
  assert.deepEqual([place('Befallen')?.motes, place('Befallen')?.fragments, all.older], [5, 4, 2])
  assert.equal(place('Kedge Keep')?.fragments, null)
})

test('a place with few runs never outranks a measured one, either way round', () => {
  const many = Array.from({ length: RANKED_RUNS }, () => [run('Slow', 60, gains(1)), run('Fast', 60, gains(5))]).flat()
  const { rows } = crawlPlaces([...many, run('Once', 1, gains(9)), run('Dry', 60, gains(0))])
  const order = (key: 'motesPerHour' | 'runs', dir: 'asc' | 'desc'): string[] => sortCrawlPlaces(rows, { key, dir }).map((r) => r.zone)
  assert.deepEqual(order('motesPerHour', 'desc'), ['Fast', 'Slow', 'Once', 'Dry'])
  assert.deepEqual(order('motesPerHour', 'asc'), ['Slow', 'Fast', 'Dry', 'Once'])
  assert.deepEqual(order('runs', 'asc').slice(0, 2).sort(), ['Dry', 'Once'], 'a plain column sorts them all')
})

test('the runs table sorts by motes, an unknown one last', () => {
  const rows = crawlRunRows([run('A', 1), run('B', 1, gains(1)), run('C', 1, gains(3))])
  assert.deepEqual(sortCrawlRunRows(rows, { key: 'motes', dir: 'desc' }).map((r) => r.zone), ['C', 'B', 'A'])
  assert.deepEqual(sortCrawlRunRows(rows, { key: 'motes', dir: 'asc' }).map((r) => r.zone), ['B', 'C', 'A'])
})

test('the last crawl is the newest finished one, and an archive carries its gains', () => {
  const older = { live: null, runs: [run('A', 1, gains(2))] }
  assert.equal(lastCrawl(mergeCrawlKills(older, { live: null, runs: [] })?.runs ?? [])?.gains?.potential[0].c, 2)
  assert.equal(lastCrawl(mergeCrawlKills(older, { live: null, runs: [run('B', 1)] })?.runs ?? [])?.zone, 'B')
  assert.equal(lastCrawl([]), null)
})

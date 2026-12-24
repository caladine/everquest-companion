// levelingAdvisor.test.mts — "Where next, from your log" (src/shared/levelingAdvisor.ts, queue item 9):
// the rate maths over the Guide's level rows (levels, kills and hours per zone at a band, solo and
// group apart, the usual, small samples last), the wiki's untried zones after, and the kills counted
// from real log lines through the Guide's own fold (`guideFromLog`, `GuideLog.kills`).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  SMALL_KILLS,
  advisorBand,
  measuredAt,
  mineDetails,
  untriedDetails,
  vsUsualText,
  whereNext,
  type WikiZone
} from '../src/shared/levelingAdvisor'
import { guideFromLog, type LevelKillRow } from '../src/shared/levelingGuideLog'
import type { LevelRow } from '../src/shared/levelingGuide'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { LevelEvent } from '../src/shared/types'

const close = (a: number, b: number, eps = 1e-9): void => assert.ok(Math.abs(a - b) <= eps, `${String(a)} != ${String(b)}`)

test('the band: the level and 2 either side, inside 1 and the cap', () => {
  assert.deepEqual(advisorBand(40, 55), { lo: 38, hi: 42 })
  assert.deepEqual(advisorBand(1, 55), { lo: 1, hi: 3 })
  assert.deepEqual(advisorBand(54, 55), { lo: 52, hi: 55 })
})

test('rates: levels, kills and hours summed per zone and side over the band; a row at ding D is play at D - 1', () => {
  const levels: LevelRow[] = [
    ['Kedge Keep', 40, 'S', 1, 1.25], // at 39
    ['Kedge Keep', 41, 'S', 0.5, 0.75], // at 40
    ['Kedge Keep', 44, 'S', 1, 0.1], // at 43: outside 38-42
    ['The Overthere', 41, 'G', 0.4, 0.5],
    ['The Overthere', 41, 'S', 0.1, 0.25]
  ]
  const kills: LevelKillRow[] = [
    ['Kedge Keep', 40, 'S', 40],
    ['Kedge Keep', 41, 'S', 20],
    ['Kedge Keep', 44, 'S', 99],
    ['The Overthere', 41, 'G', 40],
    ['The Overthere', 41, 'S', 5]
  ]
  const r = measuredAt(levels, kills, advisorBand(40, 55))
  const kedge = r.zones.find((z) => z.zone === 'Kedge Keep')
  assert.ok(kedge)
  const s = kedge.sides.S
  assert.ok(s)
  close(s.levels, 1.5)
  close(s.hours, 2)
  assert.equal(s.kills, 60)
  close(s.levelsPerHour, 0.75)
  close(s.killsPerHour, 30)
  close(s.pctPerKill ?? NaN, 2.5) // 150% of a level over 60 kills
  assert.equal(s.small, false)
  // the usual pools every zone on one side only: solo = Kedge + Overthere solo
  const us = r.usual.S
  assert.ok(us)
  close(us.levelsPerHour, 1.6 / 2.25)
  close(kedge.vsUsual ?? NaN, 0.75 / (1.6 / 2.25))
  // group never pools with solo
  close(r.usual.G?.levelsPerHour ?? NaN, 0.8)
})

test('a small sample ranks after every zone that is not, however fast; the better side is shown', () => {
  const levels: LevelRow[] = [
    ['Fast But Brief', 41, 'S', 0.5, 0.2], // 2.5 lvl/hr, 12 min
    ['Steady', 41, 'G', 1, 2], // 0.5 lvl/hr
    ['Slow', 41, 'S', 0.5, 2] // 0.25 lvl/hr
  ]
  const kills: LevelKillRow[] = [
    ['Fast But Brief', 41, 'S', 10],
    ['Steady', 41, 'G', 80],
    ['Slow', 41, 'S', 50]
  ]
  const r = measuredAt(levels, kills, advisorBand(40, 55))
  assert.deepEqual(
    r.zones.map((z) => z.zone),
    ['Steady', 'Slow', 'Fast But Brief']
  )
  assert.equal(r.zones[2]?.best.small, true)
  assert.match(mineDetails(r.zones[2]!, r).join('\n'), /Small sample/)
  // a zone with both sides: the faster one that is not small
  const both = measuredAt(
    [
      ['Z', 41, 'S', 1, 0.1],
      ['Z', 41, 'G', 1, 1]
    ],
    [
      ['Z', 41, 'S', 5],
      ['Z', 41, 'G', SMALL_KILLS]
    ],
    advisorBand(40, 55)
  )
  assert.equal(both.zones[0]?.best.mode, 'G')
  assert.equal(vsUsualText(both.zones[0]!), 'about your usual')
})

test('where next: measured first, then the wiki zones not measured at the band, any version folded', () => {
  const r = measuredAt([['Kedge Keep 4 (Refined)', 41, 'S', 1, 1]], [['Kedge Keep 4 (Refined)', 41, 'S', 40]], advisorBand(40, 55))
  const wiki: WikiZone[] = [
    { zone: 'Kedge Keep', lo: 35, hi: 45, open: false, src: 'wiki' },
    { zone: 'Lake of Ill Omen', lo: 35, hi: 45, open: false, src: 'wiki' },
    { zone: 'The Overthere', lo: 30, hi: 40, open: true, src: 'mobs' }
  ]
  const picks = whereNext(r.zones, wiki)
  assert.deepEqual(
    picks.map((p) => [p.kind, p.zone.zone]),
    [
      ['mine', 'Kedge Keep 4 (Refined)'],
      ['untried', 'Lake of Ill Omen'],
      ['untried', 'The Overthere']
    ]
  )
  assert.match(untriedDetails(wiki[2]!, r.band).join('\n'), /no XP measured here at levels 38-42.*\n.*mob levels: 30\+/)
})

// ---- real log lines through the Guide's own fold --------------------------------------------------

const STAMP = /^\[\w{3} (\w{3}) (\d{2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})\] (.*)$/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The engine's progression columns for the few line kinds the fixture holds (zone, kill, slain-by,
 *  experience, ding), read as the engine's parser reads them. */
function foldFixture(text: string): { snap: ProgressionSnap; dings: LevelEvent[] } {
  const exp: { ts: number; pct: number; party: boolean }[] = []
  const killTs: number[] = []
  const witnessTs: number[] = []
  const zones: { name: string; ts: number }[] = []
  const dings: LevelEvent[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = STAMP.exec(line)
    if (!m) continue
    const ts = new Date(Number(m[6]), MONTHS.indexOf(m[1] ?? ''), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])).getTime()
    const body = m[7] ?? ''
    let g: RegExpExecArray | null
    if ((g = /^You have entered (.+)\.$/.exec(body))) zones.push({ name: g[1] ?? '', ts })
    else if (/^You have slain .+!$/.test(body)) killTs.push(ts)
    else if (/ has been slain by .+!$/.test(body)) witnessTs.push(ts)
    else if ((g = /^You gain (party )?experience!(?: \(([\d.]+)%\))?$/.exec(body))) exp.push({ ts, pct: g[2] === undefined ? -1 : Number(g[2]), party: g[1] !== undefined })
    else if ((g = /^You have gained a level! Welcome to level (\d+)!$/.exec(body))) dings.push({ ts, level: Number(g[1]) })
  }
  const last = Math.max(...exp.map((e) => e.ts), ...dings.map((d) => d.ts))
  const snap: ProgressionSnap = {
    expTs: exp.map((e) => e.ts),
    expPct: exp.map((e) => e.pct),
    expFlag: exp.map((e) => (e.pct < 0 ? 1 : 0) | (e.party ? 2 : 0)),
    killTs,
    killZone: killTs.map(() => 0),
    killCredit: killTs.map(() => 0),
    witnessTs,
    recentKills: [],
    lootTs: [],
    zoneStart: zones.map((z) => z.ts),
    zoneEnd: zones.map((z, i) => zones[i + 1]?.ts ?? last + 1),
    zoneName: zones.map((z) => z.name),
    offlineStart: [],
    offlineEnd: [],
    offlineCamped: [],
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    coinTs: [],
    coinCopper: [],
    coinSold: [],
    lastTs: last,
    windowStart: 0,
    dropped: 0
  }
  return { snap, dings }
}

test('real log lines: kills are the experience lines each zone was measured from, solo and party', () => {
  const text = readFileSync(fileURLToPath(new URL('./fixtures/leveling-advisor.log', import.meta.url)), 'utf8')
  const { snap, dings } = foldFixture(text)
  const log = guideFromLog({ snap, dings, spends: [], loot: [], rate: 'raw' })
  const killsOf = (zone: string): number => log.kills.filter((k) => k[0] === zone).reduce((a, k) => a + k[3], 0)
  // 40 sharks in Kedge Keep (ding 40), 12 sarnak in Lake of Ill Omen and 20 party kills in The
  // Overthere (ding 41): one experience line each
  assert.equal(killsOf('Kedge Keep'), 40)
  assert.equal(killsOf('Lake of Ill Omen'), 12)
  assert.equal(killsOf('The Overthere'), 20)
  assert.deepEqual(
    log.kills.map((k) => [k[0], k[1], k[2]]).sort(),
    [
      ['Kedge Keep', 40, 'S'],
      ['Lake of Ill Omen', 41, 'S'],
      ['The Overthere', 41, 'G']
    ]
  )

  const r = measuredAt(log.data.levels, log.kills, advisorBand(40, 55))
  const kedge = r.zones.find((z) => z.zone === 'Kedge Keep')!
  // 40 kills two minutes apart: 78 active minutes, one whole level (100% stated)
  close(kedge.best.hours, 78 / 60, 1e-6)
  close(kedge.best.levelsPerHour, 60 / 78, 1e-6)
  close(kedge.best.pctPerKill ?? NaN, 2.5, 1e-6)
  assert.equal(kedge.best.small, false)
  // ding 41 split by stated percent: 60% Lake (12 x 5%), 40% Overthere (20 x 2%), each a small sample
  const lake = r.zones.find((z) => z.zone === 'Lake of Ill Omen')!
  close(lake.best.levels, 0.6, 1e-6)
  close(lake.best.pctPerKill ?? NaN, 5, 1e-6)
  assert.equal(lake.best.small, true)
  const over = r.zones.find((z) => z.zone === 'The Overthere')!
  assert.equal(over.best.mode, 'G')
  close(over.best.pctPerKill ?? NaN, 2, 1e-6)
  assert.equal(r.zones[0]?.zone, 'Kedge Keep')
  // nothing at 30: no zone measured there
  assert.equal(measuredAt(log.data.levels, log.kills, advisorBand(30, 55)).zones.length, 0)
})

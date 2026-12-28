// levelingGuideLevelProof.test.mts — My log files play only at a level the log proves (src/shared/
// levelingGuideSpans.ts and levelingGuideStretch.ts; owner's log, 2026-12-28). A loadout swap prints
// nothing: hours on a level-55 loadout after a ding to 49 sat at 49 until the next ding, then vanished,
// and hours between two dings one level apart stayed at the lower one for good. Synthetic lines.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guideFromLog, levelLookup, levelSpans, type GuideLog } from '../src/shared/levelingGuideLog'
import { at, dingsOf, snapOf, type Told } from './toldLog.mts'

const guide = (o: Told): GuideLog => guideFromLog({ snap: snapOf(o), dings: dingsOf(o), spends: [], loot: [], rate: 'base' })
/** [zone, level, minutes] of each gold row. */
const farm = (log: GuideLog): [string, number, number][] => log.data.gold.filter((g) => g[3] > 0).map((g) => [g[0], g[1], Math.round(g[3] * 60)])

// The owner's Dec 14 to 23 shape: 55 reached, a ding to 49 on another loadout, back on the 55 after a
// login, then days later a third loadout's ding to 13.
const nights: Told = {
  play: [
    { zone: 'The Plane of Fear', from: at(14, 19, 10), n: 31, pct: 3 },
    { zone: 'Chardok', from: at(15, 20, 5), n: 61, pct: null },
    { zone: 'Befallen', from: at(23, 21, 5), n: 12, pct: 5 }
  ],
  dings: [
    [at(9, 1), 55],
    [at(14, 19, 9), 48],
    [at(14, 19, 45), 49],
    [at(23, 21, 17), 13]
  ],
  logins: [
    [at(9, 2), at(14, 19, 0)],
    [at(14, 20), at(15, 20)],
    [at(15, 22), at(23, 21)]
  ]
}

test("a player's My log: an evening on the level-55 loadout after a ding to 49 is at 55, and stays there when a later ding comes", () => {
  const before = guide({ ...nights, until: at(16, 0) })
  assert.deepEqual(farm(before), [
    ['The Plane of Fear', 48, 30],
    ['Chardok', 55, 60]
  ])
  const after = guide(nights)
  for (const row of farm(before)) assert.ok(farm(after).some((r) => r.join() === row.join()), `${row.join(' ')} is still there`)
  assert.ok(farm(after).some((r) => r[0] === 'Befallen' && r[1] === 12))
})

test('two dings one apart hold hours on another loadout: those are at its level, in neither the gold nor the ding of the lower one', () => {
  const told: Told = {
    play: [
      { zone: 'Befallen', from: at(20, 18, 1), n: 20, pct: 2.5 },
      { zone: 'Chardok', from: at(20, 20, 5), n: 61, pct: null },
      { zone: 'Befallen', from: at(21, 18, 1), n: 20, pct: 2.5 }
    ],
    dings: [
      [at(9, 1), 55],
      [at(20, 18), 19],
      [at(21, 18, 20) + 30_000, 20]
    ],
    logins: [
      [at(20, 19), at(20, 20)],
      [at(20, 22), at(21, 18)]
    ]
  }
  const log = guide(told)
  assert.deepEqual(farm(log), [
    ['Befallen', 19, 38],
    ['Chardok', 55, 60]
  ])
  assert.equal(log.unknownHours, 0)
  assert.deepEqual(
    log.data.levels.map((l) => [l[0], l[1], l[3], Math.round(l[4] * 60)]),
    [['Befallen', 20, 1, 38]]
  )
})

test("cap time in the ding's own zone is not counted in the ding's hours", () => {
  const log = guide({
    play: [
      { zone: 'Befallen', from: at(20, 18, 1), n: 20, pct: 2.5 },
      { zone: 'Befallen', from: at(20, 20, 5), n: 61, pct: null },
      { zone: 'Befallen', from: at(21, 18, 1), n: 20, pct: 2.5 }
    ],
    dings: [
      [at(9, 1), 55],
      [at(20, 18), 19],
      [at(21, 18, 20), 20]
    ],
    logins: [
      [at(20, 19), at(20, 20)],
      [at(20, 22), at(21, 18)]
    ]
  })
  assert.deepEqual(
    log.data.levels.map((l) => [l[1], Math.round(l[4] * 60)]),
    [[20, 38]]
  )
})

// One loadout: a ding to 30, then three evenings and no ding.
const evenings: Told = {
  play: [20, 21, 22, 23].map((d) => ({ zone: 'Unrest', from: at(d, 18, 1), n: 16, pct: 1 })),
  dings: [
    [at(19, 18), 29],
    [at(20, 18), 30]
  ],
  logins: [20, 21, 22].map((d) => [at(d, 19), at(d + 1, 18)])
}

test('a player whose log shows no loadout swap keeps every evening after a ding at its level', () => {
  for (const until of [21, 22, 23]) {
    const log = guide({ ...evenings, until: at(until, 23) })
    assert.deepEqual(farm(log), [['Unrest', 30, (until - 19) * 15]])
    assert.equal(log.unknownHours, 0)
  }
})

test('after a first sign of a second loadout the same player keeps only the evening of the ding', () => {
  const only = (o: Told, besides = 0): void => {
    const log = guide(o)
    assert.equal(farm(log).find((r) => r[1] === 30)?.[2], 15)
    assert.ok(Math.abs(log.unknownHours - 0.75 - besides) < 1e-9)
  }
  only({ ...evenings, dings: [[at(18, 18), 41], [at(19, 18), 29], [at(20, 18), 30]] })
  only({ ...evenings, who: [[at(19, 19), 41]] })
  only({ ...evenings, play: [{ zone: 'Hate', from: at(19, 18, 30), n: 10, pct: null }, ...evenings.play] }, 0.15)
})

test('a sign after the ding takes that evening and later ones, not the evenings before it', () => {
  const [a, b, c, d] = evenings.play
  const signs = [
    { ...c, pct: null },
    { ...c, pct: 0.05 },
    { ...c, pct: 6 }
  ]
  for (const sign of signs) {
    const log = guide({ ...evenings, play: [a, b, sign, d] })
    assert.deepEqual(farm(log), [['Unrest', 30, 30]])
    assert.ok(Math.abs(log.unknownHours - 0.5) < 1e-9)
  }
  // a few lines too small to state a percent are no sign
  assert.deepEqual(farm(guide({ ...evenings, play: [a, b, { ...c, n: 3, pct: null }, d] })), [['Unrest', 30, 47]])
})

test('once a swap is seen, play after a login is left out and counted as unknown until a ding or your own /who says the level', () => {
  const told: Told = {
    play: [
      { zone: 'Unrest', from: at(20, 18, 1), n: 11, pct: 1 },
      { zone: 'Mistmoore', from: at(21, 18, 1), n: 31, pct: 1 }
    ],
    dings: [
      [at(19, 18), 12],
      [at(20, 18), 30]
    ],
    logins: [[at(20, 19), at(21, 18)]]
  }
  const open = guide(told)
  assert.deepEqual(farm(open), [['Unrest', 30, 10]])
  assert.ok(Math.abs(open.unknownHours - 0.5) < 1e-9)
  for (const said of [{ ...told, who: [[at(21, 18, 0), 34]] as [number, number][] }, { ...told, dings: [...told.dings, [at(21, 18, 40), 35]] as [number, number][] }]) {
    const log = guide({ ...said, play: said.who ? told.play : [told.play[0], { ...told.play[1], pct: 3 }] })
    assert.deepEqual(farm(log).find((r) => r[0] === 'Mistmoore'), ['Mistmoore', 34, 30])
    assert.equal(log.unknownHours, 0)
  }
})

test('after Rulers of Kunark lines with no percent are 55 only once the character is seen at 55; before it the cap is 50', () => {
  const told: Told = {
    play: [
      { zone: 'Unrest', from: at(20, 18, 1), n: 11, pct: 1 },
      { zone: 'Chardok', from: at(21, 18, 1), n: 31, pct: null }
    ],
    dings: [[at(20, 18), 30]],
    logins: [[at(20, 19), at(21, 18)]]
  }
  const log = guide(told)
  assert.deepEqual(farm(log), [['Unrest', 30, 10]])
  assert.ok(Math.abs(log.unknownHours - 0.5) < 1e-9)
  assert.ok(farm(guide({ ...told, who: [[at(19, 18), 55]] })).some((r) => r[0] === 'Chardok' && r[1] === 55))
  const day = 86_400_000
  const early: Told = {
    play: told.play.map((p) => ({ ...p, from: p.from - 16 * day })),
    dings: [[at(20, 18) - 16 * day, 30]],
    logins: [[at(20, 19) - 16 * day, at(21, 18) - 16 * day]]
  }
  assert.ok(farm(guide(early)).some((r) => r[0] === 'Chardok' && r[1] === 50))
})

test('a /who printed a few seconds after a ding can still state the level before it: the ding stands', () => {
  const told: Told = { play: [{ zone: 'Unrest', from: at(20, 18, 1), n: 11, pct: 1 }], dings: [[at(20, 18), 30]], who: [[at(20, 18) + 12_000, 29]] }
  assert.deepEqual(farm(guide(told)), [['Unrest', 30, 10]])
})

test('a few lines with no percent among stated ones, and a crawl reward line, are not a swap', () => {
  const told: Told = {
    play: [
      { zone: 'Unrest', from: at(5, 18, 1), n: 20, pct: 2 },
      { zone: 'Unrest', from: at(5, 18, 21), n: 2, pct: null },
      { zone: 'Unrest', from: at(5, 18, 23), n: 20, pct: 2 }
    ],
    dings: [
      [at(5, 18), 30],
      [at(5, 18, 43), 31]
    ]
  }
  const levels = levelSpans(dingsOf(told), [], snapOf(told)).map((s) => s.level)
  assert.deepEqual(levels, [29, 30, 31])
  // a login right after the crawl: its one line would otherwise stand alone as the cap's
  const crawl: Told = { ...told, play: [told.play[0], { zone: 'Unrest', from: at(5, 18, 21), n: 1, pct: null }], logins: [[at(5, 18, 22), at(5, 18, 24)]] }
  const snap = { ...snapOf(crawl), crawlTs: [at(5, 18, 21)] }
  assert.equal(levelLookup(levelSpans(dingsOf(crawl), [], snap))(at(5, 18, 21)), 30)
})

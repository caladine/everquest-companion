// respawnStartOver.test.mts — "Start over" on a watched mob (2026-12-22, the scan of other EQL apps'
// asks, theme 2: "remove a mob", reset a learned time). The watch's `since` forgets the kills before
// it: the engine leaves out their clock and the gaps they ended (`fold/tests/respawn_start_over.rs`);
// here, the watch-list write, the store normalizer, and the archive join, which must not bring an
// archived clock or gap of a forgotten kill back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeRespawnPrefs, type RespawnRow, type RespawnSnap } from '../src/shared/respawn'
import { respawnWithCustom, respawnWithSharedName, respawnWithStartOver } from '../src/shared/respawnWatchList'
import { forgotten, mergeRespawn } from '../src/shared/logArchive/mergeRespawn'

const T = 1_765_000_000_000

const prefs = (over: Partial<RespawnSnap['prefs']['watches'][number]> = {}): RespawnSnap['prefs'] => ({
  watches: [{ key: 'crypt caretaker', display: 'crypt caretaker', ...over }]
})

test('Start over stamps the watch, keeping its typed number and its shared-name switch', () => {
  const next = respawnWithStartOver(prefs({ customSec: 1290, sharedName: true }), 'Crypt Caretaker', T)
  assert.deepEqual(next.watches[0], { key: 'crypt caretaker', display: 'crypt caretaker', customSec: 1290, sharedName: true, since: T })
})

test('Start over on a mob not watched, or at no time, changes nothing', () => {
  const p = prefs()
  assert.equal(respawnWithStartOver(p, 'a gnoll', T), p)
  assert.equal(respawnWithStartOver(p, 'crypt caretaker', Number.NaN), p)
})

test('typing a number or flipping the switch afterwards keeps the Start over', () => {
  const started = respawnWithStartOver(prefs(), 'crypt caretaker', T)
  assert.equal(respawnWithCustom(started, 'crypt caretaker', 'crypt caretaker', 1290).watches[0].since, T)
  assert.equal(respawnWithCustom(started, 'crypt caretaker', 'crypt caretaker').watches[0].since, T)
  assert.equal(respawnWithSharedName(started, 'crypt caretaker', 'crypt caretaker', true).watches[0].since, T)
})

test('the store keeps a Start over and drops a nonsense one', () => {
  const read = (since: unknown): number | undefined =>
    normalizeRespawnPrefs({ watches: [{ key: 'crypt caretaker', display: 'crypt caretaker', since }] }).watches[0].since
  assert.equal(read(T), T)
  assert.equal(read(-1), undefined)
  assert.equal(read('soon'), undefined)
})

const row = (over: Partial<RespawnRow>): RespawnRow => ({
  id: 'the ruins of sebilis::crypt caretaker',
  key: 'crypt caretaker',
  display: 'crypt caretaker',
  zone: 'The Ruins of Sebilis',
  baseTs: T - 3_600_000,
  basis: 'death',
  source: 'observed',
  samples: 1,
  kills: 2,
  observedMs: 1_290_000,
  estimateMs: 1_290_000,
  gapsMs: [1_290_000],
  ...over
})

const snap = (rows: RespawnRow[], p: RespawnSnap['prefs'], learned?: RespawnSnap['learned']): RespawnSnap => ({
  v: 4,
  zone: 'The Ruins of Sebilis',
  rows,
  recent: [],
  prefs: p,
  ...(learned === undefined ? {} : { learned })
})

test('the join drops an archived clock of a kill before the Start over', () => {
  const merged = mergeRespawn(snap([row({})], prefs()), snap([], prefs({ since: T })))
  assert.deepEqual(merged?.rows, [])
})

test('an archived clock of a kill after the Start over stays', () => {
  const merged = mergeRespawn(snap([row({ baseTs: T + 60_000 })], prefs()), snap([], prefs({ since: T })))
  assert.equal(merged?.rows.length, 1)
})

test('the gaps a forgotten kill ended leave the pool; an archive with no ends loses them all', () => {
  const learned = [
    { id: 'x', key: 'crypt caretaker', display: 'crypt caretaker', zone: 'The Ruins of Sebilis', gapsMs: [1_290_000, 1_300_000], endsMs: [T + 5, T - 5] },
    { id: 'y', key: 'crypt caretaker', display: 'crypt caretaker', zone: 'Old', gapsMs: [1_280_000] },
    { id: 'z', key: 'a gnoll', display: 'a gnoll', zone: 'Guk', gapsMs: [90_000] }
  ]
  const out = forgotten(learned, new Map([['crypt caretaker', T]]))
  assert.deepEqual(out[0].gapsMs, [1_290_000])
  assert.deepEqual(out[1].gapsMs, [])
  assert.deepEqual(out[2], learned[2], 'another mob is untouched')
})

test('the published evidence keeps every gap, ends joined beside them', () => {
  const older = snap([], prefs(), [{ id: 'the ruins of sebilis::crypt caretaker', key: 'crypt caretaker', display: 'crypt caretaker', zone: 'The Ruins of Sebilis', gapsMs: [1_300_000] }])
  const newer = snap([], prefs({ since: T }), [
    { id: 'the ruins of sebilis::crypt caretaker', key: 'crypt caretaker', display: 'crypt caretaker', zone: 'The Ruins of Sebilis', gapsMs: [1_290_000], endsMs: [T + 5] }
  ])
  const l = mergeRespawn(older, newer)?.learned?.[0]
  assert.deepEqual(l?.gapsMs, [1_290_000, 1_300_000])
  assert.deepEqual(l?.endsMs, [T + 5, 0])
})

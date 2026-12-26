// A time zone change must not re-send the loot history (review 2026-12-26, dropObs/logZone.ts). A log
// stamp is a wall clock; the engine reads it through the PC's zone, and every report ID hashes the
// result. The "engine" here is `read` below, which restates its rule for the wall clocks each test uses.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { obsEvents, type LootRowIn } from '../src/main/dropObs/events'
import { killRows } from '../src/main/dropObs/killRows'
import { keptZone, killsInZone, lootInZone, rereadStamp, stampsInZone } from '../src/main/dropObs/logZone'
import { asState, defaultState } from '../src/main/dropObs/state'

const LA = 'America/Los_Angeles'
const NY = 'America/New_York'
const BERLIN = 'Europe/Berlin'
const utc = (iso: string): number => Date.parse(`${iso}Z`)

test('a stamp goes back to its wall clock and is read in the kept zone, each side at its own summer time', () => {
  // 13:00:28 on the wall: 20:00 UTC in Los Angeles, 17:00 in New York, 11:00 in Berlin.
  assert.equal(rereadStamp(utc('2026-08-01T17:00:28'), NY, LA), utc('2026-08-01T20:00:28'))
  assert.equal(rereadStamp(utc('2026-08-01T11:00:28'), BERLIN, LA), utc('2026-08-01T20:00:28'))
  assert.equal(rereadStamp(utc('2026-08-01T20:00:28'), LA, LA), utc('2026-08-01T20:00:28'))
  // Between the two changes (US on Mar 8, Europe on Mar 29) the gap is 8 hours, not 9.
  assert.equal(rereadStamp(utc('2026-03-15T11:00:00'), BERLIN, LA), utc('2026-03-15T19:00:00'))
  assert.equal(rereadStamp(utc('2026-01-15T11:00:00'), BERLIN, LA), utc('2026-01-15T20:00:00'))
})

test('a fixed offset, which moves at every daylight-saving change, reads the same', () => {
  // The engine falls back to `-07:00` in summer and `-08:00` in winter: one line, two readings.
  assert.equal(rereadStamp(utc('2026-08-01T21:00:00'), '-08:00', '-07:00'), utc('2026-08-01T20:00:00'))
  assert.equal(rereadStamp(utc('2026-08-01T07:30:00'), '+05:30', LA), utc('2026-08-01T20:00:00'))
})

test('daylight saving in the kept zone: the repeated hour is its first pass, the skipped hour is read at the offset before', () => {
  // Phoenix never changes: 01:30 on Nov 1 there is 08:30 UTC; Los Angeles repeats it, first at 08:30 UTC.
  assert.equal(rereadStamp(utc('2026-11-01T08:30:00'), 'America/Phoenix', LA), utc('2026-11-01T08:30:00'))
  assert.equal(rereadStamp(utc('2026-11-01T09:30:00'), 'America/Phoenix', LA), utc('2026-11-01T10:30:00'))
  // 02:30 on Mar 8 does not exist in Los Angeles; the engine reads it at -08:00.
  assert.equal(rereadStamp(utc('2026-03-08T09:30:00'), 'America/Phoenix', LA), utc('2026-03-08T10:30:00'))
})

test("daylight saving in the engine's zone: the hour that stands for two wall clocks is left out, the ones around it are not", () => {
  // Berlin skips 02:xx on Mar 29, so 02:30 and 03:30 both read as 01:30 UTC there.
  assert.equal(rereadStamp(utc('2026-03-29T01:30:00'), BERLIN, LA), null)
  assert.equal(rereadStamp(utc('2026-03-29T00:30:00'), BERLIN, LA), utc('2026-03-29T08:30:00'))
  assert.equal(rereadStamp(utc('2026-03-29T02:30:00'), BERLIN, LA), utc('2026-03-29T11:30:00'))
  // Two zones that skip the same hour agree on it, so nothing is left out.
  assert.equal(rereadStamp(utc('2026-03-08T07:30:00'), NY, LA), utc('2026-03-08T10:30:00'))
})

/** The engine's reading of a summer wall clock (no change of offset near it). */
const HOURS: Record<string, number> = { [LA]: 7, [NY]: 4 }
const read = (wall: string, zone: string): number => utc(wall) + HOURS[zone] * 3_600_000

const WALLS = ['2026-08-01T13:00:28', '2026-08-01T13:00:28', '2026-08-02T23:59:59', '2026-08-03T00:10:00']
const loot = (zone: string, walls = WALLS): LootRowIn[] => walls.map((w) => ({ ts: read(w, zone), item: 'Bone Chips', source: 'a rat', zone: 'Befallen' }))
const kills = (zone: string): object => ({ killTs: WALLS.map((w) => read(w, zone)), killZone: [0, 0, 0, 0], killName: [0, 0, 0, 0], killNames: ['a rat'], zoneName: ['Befallen'] })
const ctx = { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: utc('2026-09-01T00:00:00') }

const ids = (events: { id: string }[]): string[] => events.map((e) => e.id).sort()

test('THE HISTORY KEEPS ITS IDS: every loot and kill read in New York is the report sent from Los Angeles', () => {
  const counted = new Set(['a rat'])
  const sent = obsEvents(loot(LA), ctx, killRows(kills(LA), counted))
  assert.equal(sent.length, 8)
  assert.notDeepEqual(ids(obsEvents(loot(NY), ctx, killRows(kills(NY), counted))), ids(sent), 'the zone alone changes them')
  const again = obsEvents(lootInZone(loot(NY), [], NY, LA) as LootRowIn[], ctx, killRows(killsInZone(kills(NY), [], NY, LA), counted))
  assert.deepEqual(ids(again), ids(sent))
})

test('WHAT DROPS AFTER A MOVE EAST goes at once and carries the time it dropped, under the kept zone ID', () => {
  // 13:00:28 in New York is 17:00:28 UTC; the kept zone reads that wall clock as three hours later.
  const at = '2026-08-01T17:00:28.000Z'
  const here = { ...ctx, now: Date.parse(at) + 5000 }
  const [first] = lootInZone(loot(NY), [], NY, LA) as LootRowIn[]
  assert.deepEqual(obsEvents([first], here).map((e) => e.observedAt), [at])
  const own = killRows(killsInZone(kills(NY), [], NY, LA), new Set(['a rat'])).slice(0, 1)
  assert.deepEqual(obsEvents([], here, own).map((e) => e.observedAt), [at])
  assert.deepEqual(obsEvents([first], { ...here, now: here.now - 3_600_000 }), [], 'a stamp really ahead of now still waits')
})

test('ARCHIVED ROWS keep the zone they were captured in: each stretch is read by its own', () => {
  const rows = [...loot(LA, WALLS.slice(0, 1)), ...loot(NY, WALLS.slice(1, 2)), ...loot(LA, WALLS.slice(2, 3)), ...loot(NY, WALLS.slice(3))]
  // One from before the zone was kept, one captured in New York, one in Los Angeles, then the live log.
  const archived = [{ stampZone: undefined, rows: 1 }, { stampZone: NY, rows: 1 }, { stampZone: LA, rows: 1 }]
  const stamps = (served: readonly unknown[]): number[] => (served as LootRowIn[]).map((r) => r.ts)
  assert.deepEqual(stamps(lootInZone(rows, archived, NY, LA)), stamps(loot(LA)))
  // Home again: only the stretch captured away is read over.
  const home = [...loot(NY, WALLS.slice(0, 2)), ...loot(LA, WALLS.slice(2))]
  assert.deepEqual(stamps(lootInZone(home, [{ stampZone: NY, rows: 2 }], LA, LA)), stamps(loot(LA)))
  // A stretch whose zone nobody knows is left out: 0 is never sent.
  assert.deepEqual(stampsInZone([5000, 6000], [{ stampZone: '', rows: 1 }], LA, LA), [0, 6000])
  assert.deepEqual(obsEvents([{ ...loot(LA)[0], ts: 0 }], ctx), [])
})

test('nothing changes, not even the array, while the zone is the kept one', () => {
  const rows = loot(LA)
  const state = kills(LA)
  assert.equal(lootInZone(rows, [{ stampZone: undefined, rows: 2 }], LA, LA), rows)
  assert.equal(killsInZone(state, [], LA, LA), state)
})

test('a zone this computer does not know throws, so nothing is sent', () => {
  assert.throws(() => lootInZone(loot(LA), [], LA, 'Middle/Earth'), RangeError)
})

test('THE KEPT ZONE: a state from before it adopts the current one once; it moves only while nothing is booked', () => {
  const old = asState({ version: 1, delivered: ['eqc-1'] })
  assert.equal(old.stampZone, '')
  assert.equal(keptZone(old, LA), LA)
  assert.equal(keptZone(old, NY), LA, 'adopted once')
  assert.equal(asState({ ...old }).stampZone, LA, 'and saved')
  const fresh = defaultState()
  assert.equal(keptZone(fresh, LA), LA)
  assert.equal(keptZone(fresh, NY), NY, 'nothing was sent under the first')
})

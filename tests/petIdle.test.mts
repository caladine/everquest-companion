// The pet idle warning (competitor plan W7, owner 2026-12-22): shared/petIdle.ts decides when it is due from the engine's
// `petIdle` state (pet_idle.rs, whose own tests fold the real lines), and main/alertPetIdleSeed.ts seeds its alert.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ENGAGE_GAP_MS,
  PET_IDLE_ALERT_BANNER,
  PET_IDLE_DEFAULT_SEC,
  PET_IDLE_MAX_SEC,
  PET_IDLE_MIN_SEC,
  PET_SEEN_MS,
  asPetIdleSnap,
  inPetFight,
  petIdleCaptures,
  petIdleDue,
  petIdleSecOf,
  type PetIdleSnap
} from '../src/shared/petIdle.ts'
import { APP_SIGNAL_CAPTURES, applyCaptures } from '../src/shared/alertCaptures.ts'
import { PET_IDLE_ALERT_ID, seedPetIdleAlertOnce, withPetIdleAlert } from '../src/main/alertPetIdleSeed.ts'
import type { AlertDef } from '../src/shared/types.ts'

// p2-pet-arc-bound.log: the kobold hits you at 12:43:13, Jaber's attack order came at 12:43:12.
const FIGHT = Date.UTC(2026, 7, 6, 19, 43, 13)
const S = 1000

function snap(over: Partial<PetIdleSnap> = {}): PetIdleSnap {
  return { pet: 'Jaber', seenTs: FIGHT - S, fightTs: FIGHT, engagedTs: FIGHT, ...over }
}

test('a pet that never swung is due once the fight has run the delay, and not before', () => {
  const s = snap({ engagedTs: FIGHT + 9 * S })
  assert.equal(petIdleDue(s, FIGHT + 9 * S, 10), null)
  assert.deepEqual(petIdleDue(s, FIGHT + 10 * S, 10), { pet: 'Jaber', idleFrom: FIGHT, seconds: 10 })
})

test('the still stretch counts from the last swing, so a swinging pet is never due', () => {
  const s = snap({ swingTs: FIGHT + 11 * S, engagedTs: FIGHT + 12 * S })
  assert.equal(petIdleDue(s, FIGHT + 12 * S, 10), null)
  const due = petIdleDue(snap({ swingTs: FIGHT + 11 * S, engagedTs: FIGHT + 21 * S }), FIGHT + 21 * S, 10)
  assert.equal(due?.idleFrom, FIGHT + 11 * S, 'a new stretch is a new once-key')
})

test('no warning out of a fight: the gap since your last blow ends it', () => {
  const s = snap({ engagedTs: FIGHT + 5 * S })
  assert.equal(inPetFight(s, FIGHT + 5 * S + ENGAGE_GAP_MS), true)
  assert.equal(inPetFight(s, FIGHT + 5 * S + ENGAGE_GAP_MS + 1), false)
  assert.equal(petIdleDue(s, FIGHT + 5 * S + ENGAGE_GAP_MS + 1, 10), null)
  assert.equal(petIdleDue(snap({ fightTs: undefined, engagedTs: undefined }), FIGHT + 20 * S, 10), null, 'no fight since the zone line')
})

test('no warning on a hold: dead, backed off, holding, or a feign', () => {
  for (const hold of ['dead', 'backed', 'holding', 'feign'] as const) {
    assert.equal(petIdleDue(snap({ hold, engagedTs: FIGHT + 30 * S }), FIGHT + 30 * S, 10), null, hold)
  }
})

test('no warning without a pet, or for one the log has not shown in ten minutes', () => {
  assert.equal(petIdleDue(null, FIGHT + 30 * S, 10), null)
  const stale = snap({ seenTs: FIGHT + 30 * S - PET_SEEN_MS - 1, engagedTs: FIGHT + 30 * S })
  assert.equal(petIdleDue(stale, FIGHT + 30 * S, 10), null)
})

test('an old log read at start is no fight: the wall clock is far past its last blow', () => {
  assert.equal(petIdleDue(snap(), Date.UTC(2026, 11, 22), 10), null)
})

test('the delay is held to its bounds and defaults to 10 s', () => {
  assert.equal(petIdleSecOf(null), PET_IDLE_DEFAULT_SEC)
  assert.equal(PET_IDLE_DEFAULT_SEC, 10)
  assert.equal(petIdleSecOf(''), 10)
  assert.equal(petIdleSecOf('abc'), 10)
  assert.equal(petIdleSecOf('1'), PET_IDLE_MIN_SEC)
  assert.equal(petIdleSecOf('999'), PET_IDLE_MAX_SEC)
  assert.equal(petIdleSecOf('14.6'), 15)
})

test('the snapshot reader takes the engine state or nothing', () => {
  assert.equal(asPetIdleSnap(null), null)
  assert.equal(asPetIdleSnap({ pet: 'Jaber' }), null)
  assert.deepEqual(asPetIdleSnap(snap()), snap())
})

test('the banner fills from the captures the signal declares', () => {
  const due = petIdleDue(snap({ engagedTs: FIGHT + 12 * S }), FIGHT + 12 * S, 10)
  assert.ok(due)
  const captures = petIdleCaptures(due)
  assert.deepEqual(Object.keys(captures).sort(), [...APP_SIGNAL_CAPTURES.petIdle].sort())
  assert.equal(applyCaptures(PET_IDLE_ALERT_BANNER, captures), 'Jaber has not swung for 12s')
})

test('the alert is seeded once, off and silent (banner only), and stays deleted; Reset alerts brings it back', () => {
  const data: Record<string, unknown> = {}
  const store = { get: (k: string) => data[k], set: (k: string, v: unknown) => { data[k] = v } } as unknown as Parameters<typeof seedPetIdleAlertOnce>[1]
  const copySeed = (seeds: readonly AlertDef[]): AlertDef[] => seeds.map((a) => ({ ...a }))
  const [def] = seedPetIdleAlertOnce([], store, copySeed)
  assert.equal(def.id, PET_IDLE_ALERT_ID)
  assert.equal(def.enabled, false, 'nobody gets a banner they did not ask for')
  assert.equal(def.volume, 0, 'nothing is heard until the player raises the volume')
  assert.equal(def.bannerText, PET_IDLE_ALERT_BANNER, 'the banner is what it shows')
  assert.equal(def.audio, 'speech', 'raising the volume turns the voice on')
  assert.deepEqual(def.trigger, { type: 'app', signal: 'petIdle' })
  assert.deepEqual(seedPetIdleAlertOnce([], store, copySeed), [])
  const list = [{ ...def, enabled: true }]
  assert.equal(withPetIdleAlert(list, undefined, copySeed), list, "the player's own copy stands")
})

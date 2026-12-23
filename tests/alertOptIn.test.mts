// The alerts 0.1.83 switched on for everyone go off unless the player made them theirs (owner, 2026-12-23: "turn that
// crap off by default, unless they specifically set it"; src/main/alertOptIn.ts).

import test from 'node:test'
import assert from 'node:assert/strict'
import { CC_ENDING_ALERTS } from '../src/main/alertCcEndingSeed.ts'
import { DEBUFFED_ALERT } from '../src/main/alertDebuffedSeed.ts'
import { optInAlertsOnce } from '../src/main/alertOptIn.ts'
import { PET_IDLE_ALERT } from '../src/main/alertPetIdleSeed.ts'
import type { AlertDef } from '../src/shared/types.ts'

const SEEDS = [DEBUFFED_ALERT, PET_IDLE_ALERT, ...CC_ENDING_ALERTS]
/** As 0.1.83 stored it: on, its old note, the sound on the player's own pack. */
const shipped = (d: AlertDef): AlertDef => ({ ...d, enabled: true, note: 'Seeded default - old words', sound: { packId: 'alan-rickman', soundId: 'x' } })
type Store = Parameters<typeof optInAlertsOnce>[1]
const memStore = (): { store: Store; data: Record<string, unknown> } => {
  const data: Record<string, unknown> = {}
  return { data, store: { get: (k: string) => data[k], set: (k: string, v: unknown) => { data[k] = v } } as unknown as Store }
}

test('all four ship off', () => {
  assert.deepEqual(SEEDS.map((d) => d.id), ['debuffed', 'pet-idle', 'cc-ending', 'calm-ending'])
  for (const d of SEEDS) assert.equal(d.enabled, false, d.id)
})

test('on and untouched: switched off, the sound pack choice kept, any other alert left alone', () => {
  const { store, data } = memStore()
  const other: AlertDef = { ...shipped(DEBUFFED_ALERT), id: 'mine' }
  const out = optInAlertsOnce([...SEEDS.map(shipped), other], store)
  assert.deepEqual(out.map((d) => d.enabled), [false, false, false, false, true])
  assert.deepEqual(out[0].sound, { packId: 'alan-rickman', soundId: 'x' })
  assert.equal(out[4], other)
  assert.deepEqual(data.alerts, out, 'and saved')
})

test('changed by the player: it is theirs and stays on, exactly as they set it', () => {
  const theirs = [
    { ...shipped(DEBUFFED_ALERT), volume: 0.4 },
    { ...shipped(PET_IDLE_ALERT), bannerText: 'WAKE UP' },
    { ...shipped(CC_ENDING_ALERTS[0]), earlyWarnSec: 10 },
    { ...shipped(CC_ENDING_ALERTS[1]), bannerColor: 'red' as const }
  ]
  const { store } = memStore()
  assert.equal(optInAlertsOnce(theirs, store), theirs)
})

test('once per install: turned on afterwards, it stays on', () => {
  const { store } = memStore()
  optInAlertsOnce(SEEDS.map(shipped), store)
  const again = SEEDS.map(shipped)
  assert.equal(optInAlertsOnce(again, store), again)
})

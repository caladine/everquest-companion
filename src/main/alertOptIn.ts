// alertOptIn.ts - the alerts 0.1.83 switched on for everyone, switched off again unless the player made them theirs
// (owner, 2026-12-23, meeting the Debuffed banner in play: "turn that crap off by default, unless they specifically set
// it"). Debuffed, Pet idle, Mez or root ending and Calm ending are seeded off now (their seed files); this is the one
// step for the installs that already hold them on.
//
// UNTOUCHED MEANS STILL AS SEEDED. Any field the player changed on the Alerts tab (the volume, the words, the timing,
// the condition) makes the alert their own choice and it stays on. The sound does not count: the seeding itself points
// it at the player's sound pack, and these alerts speak rather than play it. Nor does the note, which is ours. Runs once
// per install, so an alert turned on afterwards stays on.

import { isDeepStrictEqual } from 'node:util'
import { CC_ENDING_ALERTS } from './alertCcEndingSeed'
import { DEBUFFED_ALERT } from './alertDebuffedSeed'
import { PET_IDLE_ALERT } from './alertPetIdleSeed'
import type { CachedStore } from './storeCache'
import type { StoreShape } from './storeShape'
import type { AlertDef } from '../shared/types'

const OPT_IN = new Map([DEBUFFED_ALERT, PET_IDLE_ALERT, ...CC_ENDING_ALERTS].map((d) => [d.id, d]))

/** What the player can have chosen: every field but the switch, our note and the sound; absent and undefined read the same. */
function chosen(def: AlertDef): unknown {
  const { enabled: _on, note: _note, sound: _sound, ...rest } = def
  return JSON.parse(JSON.stringify(rest))
}

/** One alert switched off when it is one of these, on, and otherwise as seeded; else the same def. */
export function optInAlert(def: AlertDef): AlertDef {
  const seed = OPT_IN.get(def.id)
  if (seed === undefined || !def.enabled || !isDeepStrictEqual(chosen(def), chosen(seed))) return def
  return { ...def, enabled: false, note: seed.note }
}

/** The stored list with the untouched ones switched off, once per install. */
export function optInAlertsOnce(alerts: AlertDef[], store: Pick<CachedStore<StoreShape>, 'get' | 'set'>): AlertDef[] {
  if (store.get('alertOptIn') === true) return alerts
  const next = alerts.map(optInAlert)
  const changed = next.some((d, i) => d !== alerts[i])
  if (changed) store.set('alerts', next)
  store.set('alertOptIn', true)
  return changed ? next : alerts
}

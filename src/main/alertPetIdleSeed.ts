// alertPetIdleSeed.ts - the pet idle warning (competitor plan W7, owner 2026-12-22): an ordinary seeded alert on the
// 'petIdle' app signal, so its sound, voice, banner and history are the Alerts tab's. When the player turns it on it fires only for
// a pet the log bound to you, in your own fight, after the delay set on the Pet Den (10 s unless changed), and never
// while the log shows the pet dead, backed off, holding, or you feigning (shared/petIdle.ts).
// OFF BY DEFAULT (owner, 2026-12-23: "turn that crap off by default, unless they specifically set it"): 0.1.83 shipped
// it on, a banner over the game nobody had asked for; alertOptIn.ts turns those off.
// SILENT TOO (coordinator review, 2026-12-22, RULES 22 "easy by default"): the game prints no guard or sit line,
// so a pet parked on guard can still fire it. Seeded at volume 0 as the quest item alerts are: the banner shows, nothing
// is heard, and raising the alert's volume on the Alerts tab turns its voice ("Pet idle") on. Seeded once, in its own
// file, for alertRespawnSeed.ts's reasons.

import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { seedAlertsOnce, seedAlertsWith, withSeededAlerts } from './alertSeeds'
import type { CachedStore } from './storeCache'
import type { StoreShape } from './storeShape'
import { PET_IDLE_ALERT_BANNER, PET_IDLE_ALERT_SPEECH } from '../shared/petIdle'
import type { AlertDef } from '../shared/types'

export const PET_IDLE_ALERT_ID = 'pet-idle'

export const PET_IDLE_ALERT: AlertDef = {
  id: PET_IDLE_ALERT_ID,
  name: 'Pet idle in your fight',
  enabled: false,
  trigger: { type: 'app', signal: 'petIdle' },
  sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffWearsOff },
  audio: 'speech',
  speech: { mode: 'custom', phrase: PET_IDLE_ALERT_SPEECH },
  // Silent: banner only until the player raises the volume (see the header).
  volume: 0,
  bannerText: PET_IDLE_ALERT_BANNER,
  // The watcher fires once per still stretch already; this only stops two stretches a second apart both speaking.
  cooldownMs: 15_000,
  note: 'Seeded default, off until you turn it on - fires when your pet has not swung in your fight for the seconds set on the Pet Den (10 unless changed). A banner only; no voice until you raise its volume.'
}

/** The list with the pet idle alert added, when the list has none (Reset alerts too). `seed` as in alertRespawnSeed.ts. */
export function withPetIdleAlert(alerts: AlertDef[], storedPrefs: unknown, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return withSeededAlerts(alerts, [PET_IDLE_ALERT], storedPrefs, seed)
}

/** The stored list with the pet idle alert added the first time only; a player who deletes it keeps it deleted. */
export function seedPetIdleAlertOnce(alerts: AlertDef[], store: Pick<CachedStore<StoreShape>, 'get' | 'set'>, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return seedAlertsOnce(alerts, store, 'alertPetIdleSeed', (list, prefs) => withPetIdleAlert(list, prefs, seed))
}

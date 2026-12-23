// alertDebuffedSeed.ts - the debuff-on-you alert (queue item 7, U2 of the 2026-12-22 user-asks scan; owner: "Queue
// it all and do it all"): an ordinary seeded alert on the 'debuffed' app signal, so its sound, voice, banner and
// history are the Alerts tab's. When the player turns it on it fires for a detrimental spell landing on you that the Buffs tab's
// "Debuffed alert" choices want (poison, disease, curse, slow, root and snare lasting 18 s or more unless changed),
// naming its cure and who in your group can cast it (shared/debuffCure.ts).
// OFF BY DEFAULT (owner, 2026-12-23: "turn that crap off by default, unless they specifically set it"): 0.1.83 shipped
// it on, a banner over the game nobody had asked for; alertOptIn.ts turns those off.
// SILENT TOO, as the pet idle alert (alertPetIdleSeed.ts): seeded at volume 0, so the banner shows and nothing
// is heard until the player raises the alert's volume on the Alerts tab. Seeded once, in its own file, for
// alertRespawnSeed.ts's reasons.

import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { seedAlertsOnce, seedAlertsWith, withSeededAlerts } from './alertSeeds'
import type { CachedStore } from './storeCache'
import type { StoreShape } from './storeShape'
import { DEBUFFED_ALERT_BANNER, DEBUFFED_ALERT_SPEECH } from '../shared/debuffCure'
import type { AlertDef } from '../shared/types'

export const DEBUFFED_ALERT_ID = 'debuffed'

export const DEBUFFED_ALERT: AlertDef = {
  id: DEBUFFED_ALERT_ID,
  name: 'Debuffed',
  enabled: false,
  trigger: { type: 'app', signal: 'debuffed' },
  sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffWearsOff },
  audio: 'speech',
  speech: { mode: 'custom', phrase: DEBUFFED_ALERT_SPEECH },
  // Silent: banner only until the player raises the volume (see the header).
  volume: 0,
  bannerText: DEBUFFED_ALERT_BANNER,
  // One landing is one firing already; this only stops an area spell's two sentences a second apart both speaking.
  cooldownMs: 3_000,
  note: 'Seeded default, off until you turn it on - a debuff landed on you: its cure and who in your group can cast it. Which debuffs: Buffs tab, "Debuffed alert". A banner only; no voice until you raise its volume.'
}

/** The list with the debuffed alert added, when the list has none (Reset alerts too). `seed` as in alertRespawnSeed.ts. */
export function withDebuffedAlert(alerts: AlertDef[], storedPrefs: unknown, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return withSeededAlerts(alerts, [DEBUFFED_ALERT], storedPrefs, seed)
}

/** The stored list with the debuffed alert added the first time only; a player who deletes it keeps it deleted. */
export function seedDebuffedAlertOnce(alerts: AlertDef[], store: Pick<CachedStore<StoreShape>, 'get' | 'set'>, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return seedAlertsOnce(alerts, store, 'alertDebuffedSeed', (list, prefs) => withDebuffedAlert(list, prefs, seed))
}

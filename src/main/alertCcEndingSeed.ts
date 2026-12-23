// alertCcEndingSeed.ts - the crowd control warnings (queue item 7, U1 of the 2026-12-22 user-asks scan; owner: "Queue
// it all and do it all"): a short warning before your mez, root or calm on a mob is due to end. Two ordinary seeded
// alerts on the parser's own break lines, each with an early-warning offset (AlertDef.earlyWarnSec), so the clock is
// the debuffs overlay's own row (the duration from the spell file, grown 5% a rank, learned from your own cycles) and
// nothing new is tracked:
//   - "Mez or root ending": `cc` with `refresh` (`Your Mesmerization spell has worn off of <mob>.`).
//   - "Calm ending": `buffFade` of a calm spell (`Your Pacify spell has worn off of <mob>.`).
// A break-family def arms from the row and still fires at the break line when the hold ends sooner, so an early wake
// is never silent. Charm is left out on purpose: a charm breaks at random well before the spell file's duration, so
// a countdown to it would be a guess; the seeded "Charm break" alert covers it.
// OFF BY DEFAULT (owner, 2026-12-23: "turn that crap off by default, unless they specifically set it"): 0.1.83 shipped
// it on, a banner over the game nobody had asked for; alertOptIn.ts turns those off.
// SILENT TOO, as the pet idle alert (alertPetIdleSeed.ts): volume 0, a banner only until the player raises
// the volume on the Alerts tab. Seeded once, in its own file, for alertRespawnSeed.ts's reasons.

import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { seedAlertsOnce, seedAlertsWith, withSeededAlerts } from './alertSeeds'
import type { CachedStore } from './storeCache'
import type { StoreShape } from './storeShape'
import { CALM_SPELLS_MOB } from '../shared/alertGroups'
import type { AlertDef } from '../shared/types'

export const CC_ENDING_ALERT_ID = 'cc-ending'
export const CALM_ENDING_ALERT_ID = 'calm-ending'

/** Seconds before the end. Long enough to recast a mez (most cast in 2 to 4 s), short enough not to nag. */
export const CC_ENDING_WARN_SEC = 6

const COMMON = {
  enabled: false,
  sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffFade },
  audio: 'speech',
  // Silent: banner only until the player raises the volume (see the header).
  volume: 0,
  earlyWarnSec: CC_ENDING_WARN_SEC,
  // Per mob, so an area mez warns for each mob rather than once for the pull.
  cooldownScope: 'target',
  cooldownMs: 2_000
} satisfies Partial<AlertDef>

export const CC_ENDING_ALERTS: AlertDef[] = [
  {
    ...COMMON,
    id: CC_ENDING_ALERT_ID,
    name: 'Mez or root ending',
    trigger: { type: 'event', kind: 'cc', where: { refresh: 'true' } },
    speech: { mode: 'custom', phrase: 'Mez ending' },
    bannerText: 'Mez or root on {target} ends',
    note: `Seeded default, off until you turn it on - ${String(CC_ENDING_WARN_SEC)}s before your mez or root on a mob is due to end (the debuffs overlay's timer), or when it breaks sooner. A banner only; no voice until you raise its volume.`
  },
  {
    ...COMMON,
    id: CALM_ENDING_ALERT_ID,
    name: 'Calm ending',
    trigger: { type: 'event', kind: 'buffFade', where: { spell: CALM_SPELLS_MOB } },
    speech: { mode: 'custom', phrase: 'Calm ending' },
    bannerText: 'Calm on {target} ends',
    note: `Seeded default, off until you turn it on - ${String(CC_ENDING_WARN_SEC)}s before your calm (Pacify, Soothe, Lull and the rest) on a mob is due to end, or when it ends sooner. A banner only; no voice until you raise its volume.`
  }
]

/** The list with the two warnings added, each when the list has none (Reset alerts too). `seed` as in alertRespawnSeed.ts. */
export function withCcEndingAlerts(alerts: AlertDef[], storedPrefs: unknown, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return withSeededAlerts(alerts, CC_ENDING_ALERTS, storedPrefs, seed)
}

/** The stored list with the warnings added the first time only; a player who deletes one keeps it deleted. */
export function seedCcEndingAlertsOnce(alerts: AlertDef[], store: Pick<CachedStore<StoreShape>, 'get' | 'set'>, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  return seedAlertsOnce(alerts, store, 'alertCcEndingSeed', (list, prefs) => withCcEndingAlerts(list, prefs, seed))
}

// shared/petIdle.ts — THE PET IDLE WARNING (competitor plan W7, owner 2026-12-22: "make our apps have
// as many (reasonable) features"): in your fight, your pet has not swung for N seconds.
//
// The engine's `petIdle` module keeps the facts as log times (`pet_idle.rs`): your pet (only one the
// log bound to you), its last swing (a melee line, landed or missed), your fight (blows by you or at
// you, a gap of ENGAGE_GAP_MS ends it) and a hold, when the log says the pet SHOULD be still (dead,
// backed off or regrouping, holding, or you feigned death). This file is the clock: due once the
// pet has stood still for the delay inside a live fight, never out of one, never on a hold, never
// for a pet unseen for PET_SEEN_MS (dismissed, left behind: the log does not say).
//
// It fires the Alerts tab's seeded 'petIdle' alert (src/main/alertPetIdleSeed.ts), once per still
// stretch: the watcher keys each firing by `idleFrom`, so a pet that swings and stops again is news
// again, and one that stays still is told once.
//
// Pure; tests/petIdle.test.mts.

export const PET_IDLE_MODULE = 'petIdle'

/** `pet_idle.rs ENGAGE_GAP_MS`: a fight is over after this long with no blow by or at you. */
export const ENGAGE_GAP_MS = 8_000

/** A pet the log has not shown for this long is not assumed to be out (dismissed, left at camp). */
export const PET_SEEN_MS = 10 * 60_000

/** The delay, in seconds: default, and the bounds a typed value is held to. */
export const PET_IDLE_DEFAULT_SEC = 10
export const PET_IDLE_MIN_SEC = 5
export const PET_IDLE_MAX_SEC = 60

/** localStorage key of the player's delay (whole seconds). */
export const PET_IDLE_SEC_KEY = 'eq.pets.idleAlertSec'

/** The seeded alert's banner and speech; the tokens are APP_SIGNAL_CAPTURES.petIdle. */
export const PET_IDLE_ALERT_BANNER = '{pet} has not swung for {seconds}s'
export const PET_IDLE_ALERT_SPEECH = 'Pet idle'

export type PetIdleHold = 'dead' | 'backed' | 'holding' | 'feign'

/** The engine's `petIdle` state; null with no pet bound. */
export interface PetIdleSnap {
  pet: string
  seenTs: number
  swingTs?: number
  hold?: PetIdleHold
  /** The current (or last) fight's first and last blow; absent after a zone line or before a fight. */
  fightTs?: number
  engagedTs?: number
}

/** A snapshot this file can read, or null. */
export function asPetIdleSnap(state: unknown): PetIdleSnap | null {
  const s = state as Partial<PetIdleSnap> | null
  if (s === null || typeof s !== 'object' || typeof s.pet !== 'string' || typeof s.seenTs !== 'number') return null
  return s as PetIdleSnap
}

/** The stored delay held to its bounds; the default when unset or not a number. */
export function petIdleSecOf(raw: string | null): number {
  const n = raw === null || raw.trim() === '' ? Number.NaN : Math.round(Number(raw))
  return Number.isFinite(n) ? Math.min(PET_IDLE_MAX_SEC, Math.max(PET_IDLE_MIN_SEC, n)) : PET_IDLE_DEFAULT_SEC
}

/** A warning to fire. */
export interface PetIdleDue {
  pet: string
  /** Since when the pet has stood still in this fight: the fight's start or its last swing. The once-key. */
  idleFrom: number
  seconds: number
}

/** True while `now` is inside a fight the log is still showing. */
export function inPetFight(s: PetIdleSnap | null, now: number): boolean {
  return s?.fightTs !== undefined && s.engagedTs !== undefined && now - s.engagedTs <= ENGAGE_GAP_MS
}

/** Is the warning due at `now` (wall clock, the log's own times are wall times) for a delay of `sec`? */
export function petIdleDue(s: PetIdleSnap | null, now: number, sec: number): PetIdleDue | null {
  if (s === null || s.hold !== undefined || !inPetFight(s, now) || s.fightTs === undefined) return null
  if (now - s.seenTs > PET_SEEN_MS) return null
  const idleFrom = Math.max(s.fightTs, s.swingTs ?? s.fightTs)
  const idle = now - idleFrom
  if (idle < sec * 1000) return null
  return { pet: s.pet, idleFrom, seconds: Math.floor(idle / 1000) }
}

/** The 'petIdle' tokens. */
export function petIdleCaptures(due: PetIdleDue): Record<string, string> {
  return { pet: due.pet, seconds: String(due.seconds) }
}

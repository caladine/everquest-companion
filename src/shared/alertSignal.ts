// Does an alert listen for an app signal? One answer for the player that fires it and for every line
// that says whether it will be heard. A plain app trigger, or an `any` holding that signal. Never an
// `all`: its conditions must match one log event, and a signal is not one.

import { cooldownOver } from './alertCooldown'
import type { AlertDef, AlertTrigger, AppSignal } from './alertTypes'

export function listensFor(trigger: AlertTrigger, signal: AppSignal): boolean {
  if (trigger.type === 'all') return false
  const conditions = trigger.type === 'any' ? trigger.conditions : [trigger]
  return conditions.some((c) => c.type === 'app' && c.signal === signal)
}

/**
 * One cooldown across the two halves of an `any` alert that holds an app signal and a log condition:
 * the engine times the log half and the player the app signal, so one happening could play twice.
 * Each half is held only by the OTHER one here (log against log stays the engine's, per target or
 * not). Every other alert passes both.
 */
export function makeHalfGate(): {
  /** A fire from the engine: play it? */
  log: (def: AlertDef, now: number) => boolean
  /** An app signal the def listens for: play it? */
  app: (def: AlertDef, now: number) => boolean
} {
  const logAt = new Map<string, number>()
  const appAt = new Map<string, number>()
  return {
    log(def, now) {
      const t = def.trigger
      if (t.type !== 'any' || !t.conditions.some((c) => c.type === 'app')) return true
      if (!cooldownOver(def, appAt.get(def.id), now)) return false
      logAt.set(def.id, now)
      return true
    },
    app(def, now) {
      if (!cooldownOver(def, appAt.get(def.id), now)) return false
      if (!cooldownOver(def, logAt.get(def.id), now)) return false
      appAt.set(def.id, now)
      return true
    }
  }
}

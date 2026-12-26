// Does an alert listen for an app signal? One answer for the player that fires it and for every line
// that says whether it will be heard. A plain app trigger, or an `any` holding that signal. Never an
// `all`: its conditions must match one log event, and a signal is not one.

import type { AlertTrigger, AppSignal } from './alertTypes'

export function listensFor(trigger: AlertTrigger, signal: AppSignal): boolean {
  if (trigger.type === 'all') return false
  const conditions = trigger.type === 'any' ? trigger.conditions : [trigger]
  return conditions.some((c) => c.type === 'app' && c.signal === signal)
}

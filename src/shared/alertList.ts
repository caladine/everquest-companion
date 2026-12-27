// The stored alert list's one write rule. Pure; tests/alertDialogRules.test.mts.

import type { AlertDef } from './alertTypes'

/** `def` in place of the alert with its id; a new one at `at` (an undone delete), else at the end. */
export function upsertAlert(list: readonly AlertDef[], def: AlertDef, at?: number): AlertDef[] {
  if (list.some((a) => a.id === def.id)) return list.map((a) => (a.id === def.id ? def : a))
  const where = typeof at === 'number' && Number.isInteger(at) && at >= 0 ? at : list.length
  return [...list.slice(0, where), def, ...list.slice(where)]
}

// buffs/useDebuffAlertPrefs.ts - which debuffs on you the "Debuffed" alert tells (shared/debuffCure.ts), kept in this
// window's storage: the Buffs tab's row and the always-mounted watcher read the same key.

import { useCallback } from 'react'
import { DEBUFF_ALERT_PREFS_KEY, debuffAlertPrefsOf, type DebuffAlertPrefs } from '@shared/debuffCure'
import { useRawPref } from '../combat/useCombatPrefs'

export function useDebuffAlertPrefs(): [DebuffAlertPrefs, (next: DebuffAlertPrefs) => void] {
  const [raw, setRaw] = useRawPref(DEBUFF_ALERT_PREFS_KEY)
  const set = useCallback((next: DebuffAlertPrefs) => setRaw(JSON.stringify(debuffAlertPrefsOf(JSON.stringify(next)))), [setRaw])
  return [debuffAlertPrefsOf(raw), set]
}

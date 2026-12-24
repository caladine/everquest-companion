// pets/usePetIdleSec.ts - the pet idle alert's delay in seconds (shared/petIdle.ts), kept in this window's storage:
// the Pet Den's field and the always-mounted watcher read the same key.

import { useCallback } from 'react'
import { PET_IDLE_SEC_KEY, petIdleSecOf } from '@shared/petIdle'
import { useRawPref } from '../combat/useCombatPrefs'

export function usePetIdleSec(): [number, (sec: number) => void] {
  const [raw, setRaw] = useRawPref(PET_IDLE_SEC_KEY)
  const set = useCallback((sec: number) => setRaw(String(petIdleSecOf(String(sec)))), [setRaw])
  return [petIdleSecOf(raw), set]
}

// maps/logBankers.ts — the bankers the player's own log named (`Targeted (Banker): <name>`; engine gaps_roles.rs), for the Zone map
// and the Cartographer. Read once a visit of either: a new one is rare, and the `gaps` module moves on every con and kill.

import { useEffect, useSyncExternalStore } from 'react'
import type { GapsSnap } from '@shared/gaps'
import { NO_BANKERS } from '../../../../shared/townServices'

let known = NO_BANKERS
let asked: Promise<void> | null = null
const listeners = new Set<() => void>()

async function read(): Promise<void> {
  const names = (await window.eq.getModuleSnapshot<GapsSnap>('gaps'))?.state.bankers ?? []
  // the same names keep the same set, so nothing is worked out again
  if (names.length === known.size && names.every((n) => known.has(n))) return
  known = new Set(names)
  for (const l of listeners) l()
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Their mob keys; empty until the first answer. */
export function useLogBankers(): ReadonlySet<string> {
  useEffect(() => {
    asked ??= read()
      .catch(() => undefined)
      .finally(() => {
        asked = null
      })
  }, [])
  return useSyncExternalStore(subscribe, () => known)
}

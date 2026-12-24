// PetIdleWatcher - fires the 'petIdle' app signal once per still stretch of your pet in your fight (shared/petIdle.ts),
// mounted for the life of the window (AppCelebrations). It reads on every move of the engine's `petIdle` module (each
// blow of the fight moves it, and an IPC delta wakes a minimized window that has slowed its own timers) and on a 1 s
// clock while a fight is on, so a pet that stands still while nothing else happens is heard too.

import { useEffect, useMemo, useRef } from 'react'
import { PET_IDLE_MODULE, asPetIdleSnap, inPetFight, petIdleCaptures, petIdleDue } from '@shared/petIdle'
import { useModule } from '../../lib/useModule'
import { useSecondsClock } from '../../lib/useSecondsClock'
import { fireAppSignal } from '../alerts/player'
import { usePetIdleSec } from './usePetIdleSec'

export default function PetIdleWatcher(): null {
  const raw = useModule<unknown>(PET_IDLE_MODULE)
  const snap = useMemo(() => asPetIdleSnap(raw), [raw])
  const [sec] = usePetIdleSec()
  const now = useSecondsClock(inPetFight(snap, Date.now()))
  // The still stretch last told about, by its start: one warning each.
  const told = useRef<number | null>(null)

  useEffect(() => {
    const due = petIdleDue(snap, Date.now(), sec)
    if (due === null || told.current === due.idleFrom) return
    told.current = due.idleFrom
    fireAppSignal('petIdle', `${due.pet} idle ${String(due.seconds)}s`, petIdleCaptures(due))
  }, [snap, now, sec])

  return null
}

// DebuffedWatcher - fires the 'debuffed' app signal once for each detrimental spell that lands on you and that the
// Buffs tab's "Debuffed alert" choices want (shared/debuffCure.ts), naming its cure and who in your group can cast it.
// Mounted for the life of the window (AppCelebrations); it reads on every move of the engine's `debuffed` module.

import { useEffect, useMemo, useRef } from 'react'
import { DEBUFFED_MODULE, asDebuffedSnap, cureCastersOf, debuffCaptures, debuffKey, debuffsDue, type GroupMemberClasses } from '@shared/debuffCure'
import type { CharacterSnap } from '@shared/characterTypes'
import { useModule } from '../../lib/useModule'
import { fireAppSignal } from '../alerts/player'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { useLoadoutParty } from '../spells/spellSetParty'
import { useDebuffAlertPrefs } from './useDebuffAlertPrefs'

/** How many once-keys are kept: the module keeps eight landings, so this is plenty. */
const TOLD_CAP = 64

export default function DebuffedWatcher(): null {
  const raw = useModule<unknown>(DEBUFFED_MODULE)
  const snap = useMemo(() => asDebuffedSnap(raw), [raw])
  const [prefs] = useDebuffAlertPrefs()
  const classes = useCurrentClasses()
  const level = useModule<CharacterSnap>('character')?.level?.level
  const party = useLoadoutParty()
  const roster = useModule<{ members?: GroupMemberClasses[] }>('roster')?.members
  const told = useRef(new Set<string>())

  useEffect(() => {
    const due = debuffsDue(snap, told.current, Date.now(), prefs)
    if (due.length === 0) return
    const casters = cureCastersOf({ classes, ...(level === undefined ? {} : { level }) }, party, roster ?? [])
    for (const l of due) {
      told.current.add(debuffKey(l))
      const captures = debuffCaptures(l, casters)
      fireAppSignal('debuffed', `${captures.spell}: ${captures.cure}`, captures)
    }
    if (told.current.size > TOLD_CAP) told.current = new Set([...told.current].slice(-TOLD_CAP))
  }, [snap, prefs, classes, level, party, roster])

  return null
}

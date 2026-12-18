// inventory/useLoadoutGear.ts — what each class loadout has equipped (fork #43; the rules are shared/loadoutGear.ts),
// live on the Inventory tab: main's memory for the active character, re-asked on a character switch and pushed on
// every change, and the FILING: each pending export the class-combo module now covers with a stated loadout is
// handed back to main to file under it (one at a time, so two of the same loadout keep the newer).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EMPTY_LOADOUT_GEAR, filingKey, filings, loadoutTags, type LoadoutGearState, type LoadoutTag } from '@shared/loadoutGear'
import { useComboIntervals } from '../profiles/ClassComboData'

export interface LoadoutGearView {
  state: LoadoutGearState
  /** item key (`gearItemKey`) -> the loadouts wearing it */
  tags: ReadonlyMap<string, readonly LoadoutTag[]>
  forget: (what: { loadout?: string; pending?: number }) => void
}

export function useLoadoutGear(): LoadoutGearView {
  const [state, setState] = useState<LoadoutGearState>(EMPTY_LOADOUT_GEAR)
  useEffect(() => {
    let alive = true
    const ask = (): void => {
      window.eq.getLoadoutGear().then(
        (s) => {
          if (alive) setState(s)
        },
        () => undefined
      )
    }
    ask()
    const offGear = window.eq.onLoadoutGear(setState)
    const offCharacter = window.eq.onCharacter(ask)
    return () => {
      alive = false
      offGear()
      offCharacter()
    }
  }, [])

  const intervals = useComboIntervals()
  // Each filing is asked once per window: an answer that still lists it pending (another character's state arriving
  // mid-switch) must not ask again in a loop.
  const asked = useRef(new Set<string>())
  const due = useMemo(() => filings(state, intervals, asked.current), [state, intervals])
  const filing = useRef(false)
  useEffect(() => {
    if (due.length === 0 || filing.current) return
    filing.current = true
    void (async () => {
      let last: LoadoutGearState | null = null
      for (const f of due) {
        asked.current.add(filingKey(f))
        last = await window.eq.fileLoadoutGear(f.at, f.classes).catch(() => null)
      }
      filing.current = false
      if (last !== null) setState(last)
    })()
  }, [due])

  const forget = useCallback((what: { loadout?: string; pending?: number }) => {
    window.eq.forgetLoadoutGear(what).then(setState, () => undefined)
  }, [])
  const tags = useMemo(() => loadoutTags(state), [state])
  return { state, tags, forget }
}

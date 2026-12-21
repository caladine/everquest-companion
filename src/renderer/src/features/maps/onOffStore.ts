// onOffStore.ts — ONE MAPS SWITCH IN localStorage: the shape every sidebar and travel switch had written out by hand
// (zonePlace.tsx, paneHidden.ts, travelCanUse.ts, travelSuccorTricks.ts). Only the non-default state is stored: on by
// default stores '0' while off, off by default stores '1' while on, and the default removes the key. The session's
// choice outlives a refused storage write. No storage-event listener: another window's change is read on the next
// notify or remount, as before.

import { useSyncExternalStore } from 'react'

export interface OnOffStore {
  load: () => boolean
  save: (on: boolean) => void
  use: () => boolean
}

/** A switch stored under `key`, `defaultOn` when nothing is stored. `listeners` may be shared with other stores, so a
 *  save notifies every subscriber of the set (zonePlace.tsx keeps one set for its three). */
export function onOffStore(key: string, defaultOn: boolean, listeners = new Set<() => void>()): OnOffStore {
  /** This session's choice, which outlives a refused storage write; null until the first save. */
  let chosen: boolean | null = null
  const load = (): boolean => {
    if (chosen !== null) return chosen
    try {
      const v = localStorage.getItem(key)
      return defaultOn ? v !== '0' : v === '1'
    } catch {
      return defaultOn
    }
  }
  const save = (on: boolean): void => {
    chosen = on
    try {
      if (on === defaultOn) localStorage.removeItem(key)
      else localStorage.setItem(key, on ? '1' : '0')
    } catch {
      // Storage refused: the choice still holds for this session.
    }
    for (const l of listeners) l()
  }
  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return {
    load,
    save,
    use: function useOnOff(): boolean {
      return useSyncExternalStore(subscribe, load)
    }
  }
}

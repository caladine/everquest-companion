// travelSuccorTricks.ts — the Closest port row's "Succor tricks" switch (fork #42, owner 2026-12-18: "maybe add options
// they can include like 'include succur tricks'"): with it on, a route may reach a zone's succor point by a succor or
// evacuate spell the character has, or by Pick Difficulty (shared/routeTime.ts SuccorTricks); off, the routes are as they
// were before. ON by default, because the issue asked for it; remembered in `eq.maps.travel.succorTricks` (only the off
// state stored). The same shape of store as "Can use" (travelCanUse.ts).

import { useMemo, useSyncExternalStore } from 'react'
import { succorPointOf } from '@shared/succor'
import { succorSpellsFor } from '@shared/succorSpells'
import { classesPlayed } from '@shared/worldMap/routePorts'
import type { SuccorTricks } from '@shared/routeTime'
import type { ProgressionSnap } from '@shared/types'
import { useComboSnap } from '../profiles/ClassComboData'
import { useSpellbookDump } from '../../lib/useSpellbookDump'
import { useModule } from '../../lib/useModule'
import { EMPTY_PROGRESSION } from '../leveling/progressionDelta'
import { useStatedLevel } from '../leveling/useStatedLevel'

export const SUCCOR_TRICKS_KEY = 'eq.maps.travel.succorTricks'

/** The switch's hover, on the Closest port row and the World map alike. */
export const SUCCOR_TRICKS_HINT =
  "Include succor tricks: a route may jump to a zone's succor point by a succor or evacuate spell you have, or by Pick Difficulty, when that saves 30 s or more of running. One a route at most; off leaves them out."

/** This session's choice, which outlives a refused storage write; null until the first save. */
let chosen: boolean | null = null
const listeners = new Set<() => void>()

export function loadSuccorTricks(): boolean {
  if (chosen !== null) return chosen
  try {
    return localStorage.getItem(SUCCOR_TRICKS_KEY) !== '0'
  } catch {
    return true
  }
}

export function saveSuccorTricks(on: boolean): void {
  chosen = on
  try {
    if (on) localStorage.removeItem(SUCCOR_TRICKS_KEY)
    else localStorage.setItem(SUCCOR_TRICKS_KEY, '0')
  } catch {
    // Storage refused: the chip still works for this session.
  }
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** "Succor tricks", live. */
export function useSuccorTricksOn(): boolean {
  return useSyncExternalStore(subscribe, loadSuccorTricks)
}

/** What the route may use to reach a succor point, or undefined with the switch off: Pick Difficulty, and the succor
 *  spells the character has (the spellbook export, else the druid and wizard classes the log has seen at its level). */
export function useSuccorTricks(): SuccorTricks | undefined {
  const on = useSuccorTricksOn()
  const book = useSpellbookDump().book
  const intervals = useComboSnap().intervals
  const level = useStatedLevel(useModule<ProgressionSnap>('progression') ?? EMPTY_PROGRESSION).level
  return useMemo(() => {
    if (!on) return undefined
    const { spells } = succorSpellsFor({ book: book ?? null, classes: classesPlayed(intervals), level: level ?? null })
    return { at: succorPointOf, pick: true, spells }
  }, [on, book, intervals, level])
}

// xpSlice.ts — WHICH STRETCH THE XP OVERLAY IS ON: the picker's rows and the resolved slice, out of the
// window's own persisted pick and the app-wide membership (XpOverlay.tsx states the rules).

import { useMemo } from 'react'
import type { OverlayConfig, ProgressionSnap } from '@shared/types'
import type { InstanceRead } from '@shared/instanceSlice'
import type { RunRead } from '@shared/runSlice'
import { resolveSlice, resolveSliceId, sliceLabel, type SliceId, type Timeslice } from '@shared/timeslice'
import type { ZoneScope } from '@shared/zoneScope'
import type { dataBounds } from '../features/leveling/zoneBands'
import type { OverlaySelectRow } from './OverlaySelect'
import { pickedXpSlice } from './xpInstance'

/** What a resolved slice needs beside the record: the app-wide membership and session mark, and the two
 *  overlay-only slices' subjects (null while their filter is not picked). */
export interface XpSliceScope {
  zoneScope: ZoneScope
  sessionMark: number | null
  instance: InstanceRead | null
  run: RunRead | null
}

/** The picker's words for the two slices this window reads only while they are picked. */
const UNPICKED_TIMING: Partial<Record<SliceId, string>> = {
  instance: 'the newest instance, until you are removed',
  run: 'your current run in the Leveling guide, to the level cap'
}

/**
 * The slice picker's rows: every slice THIS record can define, worded as the tab words them.
 *
 * The membership in force is passed in rather than defaulted, so the two zone rows are worded with
 * the same clause the span line under the numbers will use — a picker that read `every tier` while
 * the window measured one would be the caption drift this whole option is about, inside the control
 * that sets it.
 */
export function sliceRows(
  snap: ProgressionSnap,
  ids: SliceId[],
  bounds: ReturnType<typeof dataBounds>,
  scope: XpSliceScope & { picked: SliceId }
): OverlaySelectRow[] {
  const { picked, ...of } = scope
  return ids.map((id) => ({
    value: id,
    label: sliceLabel(id),
    rate: '',
    // The disambiguation line the popup already draws: the slice's own sentence-form wording, so
    // 'Zone' says which zone and 'Session' says what a session is measured from. The instance and the
    // run are read only while their filter is picked, so off it the row says what it measures.
    timing:
      (id === picked ? undefined : UNPICKED_TIMING[id]) ?? resolveSlice({ snap, bounds, id, ...of }).caption,
    live: false
  }))
}

/**
 * WHICH STRETCH THIS WINDOW IS ON, out of its own persisted config: the slice pick degraded to what
 * the record can define, and the zone membership applied to it.
 *
 * Its own hook so the component stays inside the measured complexity ceiling, and so the two knobs
 * that describe ONE scope are read in one place — a window resolving its slice here and its
 * membership somewhere else is how a caption ends up describing numbers it did not measure.
 */
export function useXpSlice(
  prog: ProgressionSnap,
  bounds: ReturnType<typeof dataBounds>,
  config: OverlayConfig | null,
  scope: XpSliceScope
): { id: SliceId; slice: Timeslice } {
  const { zoneScope, sessionMark, instance, run } = scope
  // ABSENT means `zoneSession` — and `resolveSliceId` then degrades it to `All` on a record that
  // cannot define one, which is the same fallback the tab's control performs. The SLICE is still
  // this window's own persisted knob (shared/types.ts states why); the MEMBERSHIP is not, since
  // JOS-332 — it arrives as an argument, out of the one selection main holds for every window.
  // `instance` and `run` are always offered here (with none they say so), so they never degrade.
  const picked = pickedXpSlice(config)
  const id = picked === 'instance' || picked === 'run' ? picked : resolveSliceId(picked, prog, bounds, sessionMark)
  const slice = useMemo(
    () => resolveSlice({ snap: prog, bounds, id, zoneScope, sessionMark, instance, run }),
    [prog, bounds, id, zoneScope, sessionMark, instance, run]
  )
  return { id, slice }
}

// maps/usePackData.ts — what the Cartographer view reads and writes: every mark the pack could hold, the player's picks and the
// lists they keep elsewhere in the app, and the pack on disk.

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { MapLook } from '@shared/mapInk'
import type { PackResult, PackStatus, PackStatuses } from '@shared/mapMarkers'
import type { ZonePort } from '@shared/zoneTravel'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { mobRowsNamed } from '../mobs/mobNameIndex'
import { useQuestData, type QuestDataState } from '../quests/questData'
import { questTabProgressOf } from '../quests/questProgressSeam'
import { useQuestProgress } from '../quests/useQuestProgress'
import { useRespawnSnap } from '../timers/useRespawn'
import { usePackChoices, usePackLists, usePackPicks, type PackList, type PackMix } from './packChoices'
import { packKey, packMarkers, packSources, type PackAsk, type PackMarkers, type PackSources } from './packMarkers'
import { pickPlaces, pickedPages, rowsByPage, withPicks, type PackPick, type PickPlaces } from './packPicks'
import { useLogBankers } from './logBankers'
import { useMapTrack } from './useMapTrack'
import { useMapsEra } from './useMapData'
import { useVoidlingSpots } from './useVoidlings'
import { watchZonePorts } from './zonePortsPull'

/** Everything the pack could hold; null until the ports and the quests are in. */
function usePackSources(data: QuestDataState): PackSources | null {
  const voidlings = useVoidlingSpots()
  const era = useMapsEra()
  const bankers = useLogBankers()
  const [ports, setPorts] = useState<readonly ZonePort[] | null>(null)
  useEffect(() => watchZonePorts(setPorts), [])
  const { quests, loading } = data
  return useMemo(() => (ports === null || loading ? null : packSources({ catalog: MOB_CATALOG, voidlings, ports, quests, era, bankers })), [voidlings, era, bankers, ports, quests, loading])
}

/** The player's own lists as picks: the Zone map's tracked mobs with the Timers tab's watches (which that map tracks too), and
 *  the Quests tab's favorites and plan. The quests are the current character's. */
function useOwnLists(data: QuestDataState): Record<PackList, PackPick[]> {
  const { points } = useMapTrack().state
  const { watches } = useRespawnSnap().prefs
  const { state } = useQuestProgress()
  const { pins, plan } = questTabProgressOf(state, data)
  return useMemo(() => {
    const npc = (page: string, name: string): PackPick => ({ type: 'npc', page, name })
    const quests = (pages: Iterable<string>): PackPick[] => [...pages].map((page) => ({ type: 'quest' as const, page, name: data.byPage.get(page)?.name ?? page }))
    const watched = watches.flatMap((w) => mobRowsNamed(w.display, MOB_CATALOG).map((m) => npc(m.page, m.name)))
    return {
      tracked: withPicks([], [...points.filter((p) => p.kind === 'mob').map((p) => npc(p.id, p.name)), ...watched]),
      favorites: withPicks([], quests(pins)),
      plan: withPicks([], quests(plan))
    }
  }, [points, watches, pins, plan, data])
}

export interface PackData {
  choices: PackMix
  sources: PackSources | null
  /** the class limits and the picks, as `packMarkers` takes them */
  ask: PackAsk
  /** null until the data is in */
  marks: PackMarkers | null
  key: string
  /** false while a switch settles */
  ready: boolean
  /** the picks added by name, with their places */
  places: readonly PickPlaces[]
  lists: Record<PackList, PackPick[]>
  data: QuestDataState
  /** where one pick is; null until the data is in */
  placesOf: (pick: PackPick) => PickPlaces | null
}

/** The marks for the player's choices, and what they are made of. */
export function usePackData(): PackData {
  const data = useQuestData()
  const choices = usePackChoices()
  const picks = usePackPicks()
  const listsOn = usePackLists()
  const lists = useOwnLists(data)
  const sources = usePackSources(data)
  const placesOf = useMemo(() => {
    if (sources === null) return () => null
    const rows = rowsByPage(sources)
    return (pick: PackPick): PickPlaces => pickPlaces(pick, sources, rows, { catalog: MOB_CATALOG, details: data.details, npcs: data.npcs })
  }, [sources, data])
  const places = useMemo(() => picks.flatMap((p) => placesOf(p) ?? []), [picks, placesOf])
  const { kinds, levels, narrow } = choices
  const ask = useMemo<PackAsk>(() => {
    const own = listsOn.flatMap((l) => lists[l].flatMap((p) => placesOf(p) ?? []))
    return { narrow, picks: pickedPages([...places, ...own]) }
  }, [narrow, places, listsOn, lists, placesOf])
  const now = useMemo(() => ({ want: { kinds, levels }, ask }), [kinds, levels, ask])
  // the switch turns at once; the counts of 8,000 mobs follow
  const settled = useDeferredValue(now)
  const marks = useMemo(() => (sources === null ? null : packMarkers(sources, settled.want, settled.ask)), [sources, settled])
  const key = useMemo(() => (marks === null ? '' : packKey(marks.zones)), [marks])
  return { choices, sources, ask, marks, key, ready: marks !== null && settled === now, places, lists, data, placesOf }
}

export interface Pack {
  /** the set the page is about */
  status: PackStatus | null
  /** the other look's set */
  other: PackStatus | null
  result: PackResult | null
  busy: boolean
  run: (markers: PackMarkers, choices: PackMix) => void
}

/** How often a run this view did not start is looked at, until it ends. */
const LOOK_AGAIN_MS = 1000

/** The packs on disk, and the press that writes the one of this look. A run goes on in the main process when the player leaves the tab. */
export function usePack(look: MapLook): Pack {
  const [both, setBoth] = useState<PackStatuses | null>(null)
  const [last, setLast] = useState<{ look: MapLook; result: PackResult } | null>(null)
  const [mine, setMine] = useState(false)
  const see = useCallback((): Promise<void> => window.eq.getMapPackStatus().then(setBoth, () => undefined), [])
  const status = both?.[look] ?? null
  useEffect(() => void see(), [see])
  useEffect(() => {
    if (mine || status?.running !== true) return undefined
    const again = setTimeout(() => void see(), LOOK_AGAIN_MS)
    return () => {
      clearTimeout(again)
    }
  }, [mine, status, see])
  const run = (markers: PackMarkers, { kinds, levels, symbols }: PackMix): void => {
    setMine(true)
    void window.eq
      .generateMapPack({ zones: markers.zones, kinds: [...kinds], levels, symbols, look, key: packKey(markers.zones) })
      .catch((): PackResult => ({ ok: false, reason: 'bad-request' }))
      .then(async (r) => {
        setLast({ look, result: r })
        await see()
      })
      .finally(() => {
        setMine(false)
      })
  }
  return { status, other: both?.[look === 'dark' ? 'light' : 'dark'] ?? null, result: last?.look === look ? last.result : null, busy: mine || status?.running === true, run }
}

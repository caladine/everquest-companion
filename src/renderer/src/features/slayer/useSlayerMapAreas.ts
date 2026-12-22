// slayer/useSlayerMapAreas.ts — the picked Slayer counters' areas on one map, as the Achievements
// tab's plan reads them. One reading for both maps that draw them: the Maps tab's layer
// (SlayerMapLayer.tsx) and the Map pins overlay's feed (SlayerOverlayPublisher.tsx). The text on an
// area is `areaLabel` (slayerAreas.ts) through `areaText` (shared/slayerOverlay.ts).

import { useEraView } from '../../lib/useEraFilter'
import { useEffect, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ZoneShort } from '@shared/maps'
import { eraVersion } from '@shared/metInLog'
import { useModule } from '../../lib/useModule'
import type { MobCap } from '@shared/slayer/slayerPlan'
import { zoneSlayerHere, type HereSlayer } from '@shared/zoneNeeds'
import { slayerAreas, type SlayerArea } from './slayerAreas'
import { slayerCatalog, useSlayerData } from './slayerData'
import {
  NO_FACTION_HITS_KEY,
  OUT_OF_ERA_KEY,
  SLAYER_PREFS_EVENT,
  counterRows,
  type CounterRow,
  levelCap,
  loadFlag,
  loadMaxLevel,
  loadPicks
} from './slayerRows'

/** Bumps whenever the Achievements tab saves a choice in this window. */
function usePrefsVersion(): number {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = (): void => {
      setVersion((v) => v + 1)
    }
    window.addEventListener(SLAYER_PREFS_EVENT, bump)
    return () => {
      window.removeEventListener(SLAYER_PREFS_EVENT, bump)
    }
  }, [])
  return version
}

export interface SlayerMapAreas {
  areas: SlayerArea[]
  /** counter id -> its achievement's name, for `areaLabel` */
  names: Map<string, string>
  /** how many open counters are picked; none means no layer and no switch */
  picks: number
}

/** The picked counters the newest dump still lists, and the plan's level cap, faction switch and era switch as the
 *  Achievements tab reads them. One reading for the map areas below and the Overview's "Needed here". */
export function useSlayerPicked(): { picked: CounterRow[]; cap: MobCap } {
  const { record } = useSlayerData()
  // Re-rendered when the tab saves a choice, so the reads below see it.
  usePrefsVersion()
  const pickIds = loadPicks().join('\n')
  // The Achievements tab's level cap, faction switch and era switch, read as its plan reads them,
  // so the shading and the zone list leave out the same mobs; and the log's evidence version,
  // so a flagged mob the player met is shaded again when the evidence arrives.
  const own = useModule<CharacterSnap>('character')?.level?.level
  const maxLevel = levelCap(loadMaxLevel(), own)
  const noFactionHits = loadFlag(NO_FACTION_HITS_KEY)
  const outOfEra = loadFlag(OUT_OF_ERA_KEY)
  const met = eraVersion()
  const era = useEraView('slayer', outOfEra)
  const cap = useMemo(
    () => ({ maxLevel, noFactionHits, outOfEra, met, era }),
    [maxLevel, noFactionHits, outOfEra, met, era]
  )
  const picked = useMemo(() => {
    if (record === null) return []
    const picks = new Set(pickIds.split('\n'))
    return counterRows(record, new Map()).filter((row) => picks.has(row.id))
  }, [record, pickIds])
  return { picked, cap }
}

export function useSlayerMapAreas(zone: ZoneShort | null): SlayerMapAreas {
  const { picked, cap } = useSlayerPicked()
  const areas = useMemo(
    () => (zone === null ? [] : slayerAreas(zone, slayerCatalog(), picked.map((row) => row.target), cap)),
    [zone, picked, cap]
  )
  const names = useMemo(() => new Map(picked.map((r) => [r.id, r.counter.achievement])), [picked])
  return { areas, names, picks: picked.length }
}

/** The picked counters with a mob in `zone`, by the plan's own zone rows (`planZones` over the zone's mobs): the
 *  Overview's "Needed here". Nothing is built while no counter is picked. */
export function useSlayerHere(zone: ZoneShort | null): HereSlayer[] {
  const { picked, cap } = useSlayerPicked()
  return useMemo(
    () =>
      zone === null || picked.length === 0
        ? []
        : zoneSlayerHere(slayerCatalog(), zone, picked.map((r) => ({ id: r.id, achievement: r.counter.achievement, label: r.counter.label, left: r.left, target: r.target })), cap),
    [zone, picked, cap]
  )
}

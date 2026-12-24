// overview/useNeededHere.ts — the Overview's "Needed here" (plan 2026-12-22-competitor-features.md W8): what the
// player's plans need in the zone the log last named, switching as they zone. The join is shared/zoneNeeds.ts; this
// hook only gathers its inputs, each the app's own derivation, never a second copy:
//
//   the zone            the character module's zone (the Quests tab's This zone and the quest overlay read it too)
//   the zone's mobs     the Zone & loot overlay's pack (maps/useZoneLootHere.ts `useZonePack`: committed data, asked
//                       once per zone, main keeps the last few); out-of-era mobs left out
//   quest steps, needs  the Quests tab plan's graph through its one shared slot (`useRouteGraph`, as the Maps tab's
//                       Loot here reads it), the plan's item needs and the epic keep list (`itemNeedOf`: the quest
//                       item warning's and the con card's rule), the epic list narrowed to your own classes' epics
//                       as the con card's is (owner Q28, 2026-12-22, `epicIndexForClasses`)
//   Sky                 the Sky tab's Targets model (posky/SkyNeedSource.tsx), mounted only in the Plane of Sky
//   wish list           Gear's (`useWishlist`, `wishKeysOf`)
//   Slayer              the Slayer plan's picks and caps (slayer/useSlayerMapAreas.ts `useSlayerHere`)
//   unlocks             the Unlocks tab's book over the achievements dump (`unlockBookOf`) and its givers
//                       (`unlockNeedGivers`); none without a dump, when nothing says which are still closed
//
// FAST (RULES.md rule 22): everything is in memory once loaded; a zone change re-joins one zone's mobs and asks no
// wiki. The card that reads this is its own lazy chunk (NeededHereCard), so a player who never turns it on loads none
// of it.

import { useCallback, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/types'
import type { ConNeedLookups } from '@shared/conNeeds'
import { sourceItemKey } from '@shared/itemSources'
import { wishKeysOf } from '@shared/planner/wishlist'
import { questCountKey } from '@shared/quests/questEvidence'
import { epicIndexForClasses, itemNeedOf } from '@shared/quests/questEpicKeep'
import { questItemAliases, questPlanItemNeeds } from '@shared/quests/questLootWarn'
import { questOverlayHere } from '@shared/quests/questOverlayZones'
import { zoneShortName } from '@shared/zones'
import { EMPTY_ZONE_NEEDS, zoneNeedDrops, zoneNeedMobs, zoneNeedSteps, zoneNeedUnlocks, type ZoneNeeds } from '@shared/zoneNeeds'
import { useModule } from '../../lib/useModule'
import { useAchievementBook } from '../achievements/useAchievementBook'
import { useZonePack } from '../maps/useZoneLootHere'
import { NO_SKY, inSkyZone, type SkyIndex } from '../posky/SkyNeedSource'
import { useQuestData } from '../quests/questData'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { epicIndexOf, epicListOf } from '../quests/questEpicKeepData'
import { useRouteGraph } from '../quests/questGraphHooks'
import type { QuestRoute } from '../quests/questHistory'
import { useQuestTabProgress } from '../quests/questProgressSeam'
import { useQuestViewPrefs } from '../quests/questViewPrefs'
import { useSlayerHere } from '../slayer/useSlayerMapAreas'
import { unlockBookOf, unlockNeedGivers } from '../unlocks/useUnlocksController'
import { useWishlist } from '../wishlist/useWishlist'

const PLAN_ROUTE: QuestRoute = { kind: 'plan' }
const NO_PAGE_STATE: Readonly<Record<string, unknown>> = {}

export interface NeededHere {
  /** the zone as the zone table spells it; undefined until the log names one */
  zone: string | undefined
  needs: ZoneNeeds
  /** the zone's mobs and the quest data have both arrived */
  ready: boolean
  /** the log says Plane of Sky: the caller mounts the Sky tab's Targets model and hands its index to `onSky` */
  sky: boolean
  onSky: (i: SkyIndex) => void
}

/** The plan's item needs and the epic keep list (your own classes' epics), as one lookup (`itemNeedOf`, the con card's). */
function useQuestLookup(): { look: ConNeedLookups['quest']; steps: (here: string) => ZoneNeeds['steps']; loading: boolean } {
  const data = useQuestData()
  const prog = useQuestTabProgress(data)
  const rg = useRouteGraph(PLAN_ROUTE, data, prog, NO_PAGE_STATE)
  const epicKeep = useQuestViewPrefs().epicKeep
  const planPages = prog.progress.plan
  const classes = useCurrentClasses()
  return useMemo(() => {
    const plan = rg === null ? new Map() : questPlanItemNeeds(rg.graph, rg.plan ?? [], data.items, questCountKey)
    const epic = epicIndexForClasses(epicIndexOf(data, epicKeep, planPages), epicListOf(data), classes)
    const o = { aliases: questItemAliases(data.items, questCountKey), held: prog.evidence.held }
    return {
      look: (item: string) => itemNeedOf(item, plan, epic, o),
      steps: (here: string) => zoneNeedSteps(rg?.graph ?? null, here, data.npcs),
      loading: data.loading
    }
  }, [rg, data, epicKeep, planPages, prog.evidence.held, classes])
}

export function useNeededHere(): NeededHere {
  const raw = useModule<CharacterSnap>('character')?.zone
  const zone = questOverlayHere(raw ?? undefined)
  const pack = useZonePack(raw ?? null)
  const quest = useQuestLookup()
  const wishlist = useWishlist().list
  const wished = useMemo(() => new Set(wishKeysOf(wishlist)), [wishlist])
  const sky = inSkyZone(raw ?? undefined)
  const [skyIndex, setSkyIndex] = useState<SkyIndex>(NO_SKY)
  const onSky = useCallback((i: SkyIndex) => {
    setSkyIndex(i)
  }, [])
  const slayer = useSlayerHere(zoneShortName(raw ?? undefined))
  const achievements = useAchievementBook().book

  const needs = useMemo((): ZoneNeeds => {
    if (zone === undefined || pack === null) return EMPTY_ZONE_NEEDS
    const { mobs, skyQuests } = zoneNeedMobs(pack.mobs, sky ? skyIndex : NO_SKY)
    const look: ConNeedLookups = { quest: quest.look, sky: (item) => skyQuests.get(item), wish: (item) => wished.has(sourceItemKey(item)) }
    const book = achievements === null ? null : unlockBookOf(achievements)
    return {
      steps: quest.steps(zone),
      drops: zoneNeedDrops(mobs, look),
      slayer,
      unlocks: book === null ? [] : zoneNeedUnlocks([...book.races, ...book.classes, ...book.deities], unlockNeedGivers, mobs.map((m) => m.name))
    }
  }, [zone, pack, sky, skyIndex, quest, wished, slayer, achievements])

  return { zone, needs, ready: pack !== null && !quest.loading, sky, onSky }
}

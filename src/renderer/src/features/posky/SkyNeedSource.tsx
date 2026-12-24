// posky/SkyNeedSource.tsx — the Sky tab's Targets model as "mob -> the items it gives that your shown Sky quests
// still need -> those quests", for the surfaces outside the tab that ask what a mob or a zone is wanted for: the con
// card's "Needed from this mob" (mobs/ConNeedsWatcher.tsx) and the Overview's "Needed here" (overview/useNeededHere.ts).
// Renders nothing. The Targets model is the tab's whole fold (`useProgress`), so a caller mounts this only in the
// Plane of Sky.

import { useEffect } from 'react'
import { mobKey } from '@shared/mobKey'
import { zoneShortName } from '@shared/zones'
import { useQuestIgnored } from '../favorites/useQuestFlags'
import { SKY_ZONE } from './poskyDroppers'
import { useProgress } from './useProgress'
import { useTargetsModel, useVisibleQuests } from './useQuestList'

/** A Sky target mob's needed items: item name -> the quests that want it ("Class: Quest"). */
export type SkyItems = ReadonlyMap<string, readonly string[]>
/** mob key -> its Sky items. */
export type SkyIndex = ReadonlyMap<string, SkyItems>

export const NO_SKY: SkyIndex = new Map()

const SKY_STEM = zoneShortName(SKY_ZONE)

/** The log's zone is the Plane of Sky: the log says "The Plane of Sky", so the zone table decides, not the spelling. */
export const inSkyZone = (zone: string | undefined): boolean => SKY_STEM !== null && zoneShortName(zone) === SKY_STEM

/** The Sky tab's Targets model as mob key -> items, handed to `onIndex` on every change. */
export function SkyNeedSource({ onIndex }: { onIndex: (i: SkyIndex) => void }): null {
  const { quests } = useProgress()
  const [visible] = useVisibleQuests(quests, useQuestIgnored().keys)
  const { targets } = useTargetsModel(visible)
  useEffect(() => {
    const out = new Map<string, Map<string, string[]>>()
    for (const t of targets.mobs) {
      const items = new Map<string, string[]>()
      for (const it of t.items) items.set(it.name, it.quests.map((q) => `${q.className}: ${q.questName}`))
      out.set(mobKey(t.mob.name), items)
    }
    onIndex(out)
  }, [targets, onIndex])
  return null
}

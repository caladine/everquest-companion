// mobs/ConNeedsWatcher.tsx — "NEEDED FROM THIS MOB" for the con card (2026-12-22 user-asks scan, candidate 6;
// owner: "Queue it all and do it all"). Renders nothing. On a fresh `/con` whose mob knowledge has landed, it
// joins the mob's drops (`mobDropNames(splitMobDrops(...))`: the wiki table, its common loot, your own loot off
// it) with what your plans still need, and sends the answer to main, which puts one line on the con card
// (shared/conNeeds.ts has the join and the words). Only the app window holds the plans, so it answers.
//
// THE PLANS, each the app's own derivation, never a second copy:
//   the Quests tab plan and the epic keep list   questNeedsNow.ts (the quest item warning's `needsFor`) and
//                                                `itemNeedOf`, while fewer are held than needed
//   the wish list                                Gear's (`useWishlist`), by `sourceItemKey`
//   the Plane of Sky                             the Sky tab's Targets model (`useTargetsModel` over the shown
//                                                quests), only while the con was in the Plane of Sky
// Class unlocks are Sky rewards and race unlocks are faction, and Slayer counts kills: none is a drop.
//
// COST: nothing is built until a con arrives (cons are typed by hand), the quest data loads on the first one,
// and the plan graph is built only when a drop is one the plan can need (`needsFor`). The Sky progress is
// mounted only in the Plane of Sky. AppCelebrations mounts this only while the con card overlay is open.

import { type JSX, useEffect, useMemo, useRef, useState } from 'react'
import type { ConsiderRow, ConsiderSnap } from '@shared/types'
import { conCardNeeds, type ConCardNeedsMsg } from '@shared/conNeeds'
import { itemNeedOf } from '@shared/quests/questEpicKeep'
import { QUEST_ITEM_LIVE_MS } from '@shared/quests/questLootWarn'
import { sourceItemKey } from '@shared/itemSources'
import { mobDropNames, splitMobDrops } from '@shared/mobDrops'
import { mobKey } from '@shared/mobKey'
import { useModule } from '../../lib/useModule'
import { loadQuestData, questDataNow, type QuestTabData } from '../quests/questData'
import { needsFor, useNeedsInputs } from '../quests/questNeedsNow'
import { useWishlist } from '../wishlist/useWishlist'
import { wishKeysOf } from '@shared/planner/wishlist'
import { SKY_ZONE } from '../posky/poskyDroppers'
import { useProgress } from '../posky/useProgress'
import { useTargetsModel, useVisibleQuests } from '../posky/useQuestList'
import { useQuestIgnored } from '../favorites/useQuestFlags'

/** A Sky target mob's needed items: item name -> the quests that want it ("Class: Quest"). */
type SkyItems = ReadonlyMap<string, readonly string[]>
/** mob key -> its Sky items. */
type SkyIndex = ReadonlyMap<string, SkyItems>

const NO_SKY: SkyIndex = new Map()

/**
 * The newest con, while it is news (two minutes, the quest item warning's window). The log stamps to the
 * second, so two cons can share one; the ring keeps a re-con last, so the later row wins a tie.
 */
function freshCon(rows: ConsiderSnap | null, now: number): ConsiderRow | undefined {
  let best: ConsiderRow | undefined
  for (const r of rows ?? []) if (best === undefined || r.ts >= best.ts) best = r
  return best !== undefined && now - best.ts <= QUEST_ITEM_LIVE_MS ? best : undefined
}

const inSky = (zone: string | undefined): boolean => (zone ?? '').toLowerCase().startsWith(SKY_ZONE.toLowerCase())

/** The Sky tab's Targets model as mob key -> items. Mounted only in the Plane of Sky (useProgress is the tab's whole fold). */
function SkySource({ onIndex }: { onIndex: (i: SkyIndex) => void }): null {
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

function ConNeedsWatcher(): JSX.Element | null {
  const cons = useModule<ConsiderSnap>('consider')
  const { latest } = useNeedsInputs()
  const wishlist = useWishlist().list
  const wished = useMemo(() => new Set(wishKeysOf(wishlist)), [wishlist])
  const [data, setData] = useState<QuestTabData | null>(questDataNow)
  const [sky, setSky] = useState<SkyIndex>(NO_SKY)
  const sent = useRef('')
  const con = freshCon(cons, Date.now())
  const skyHere = inSky(con?.zone)

  useEffect(() => {
    if (con?.knowledge === undefined) return
    const d = data ?? questDataNow()
    if (d === null) {
      // The first con of the session loads the quest data; this runs again when it lands.
      void loadQuestData().then(setData, () => undefined)
      return
    }
    // The row's id is the card's queue id (both the consider fold's mob key); the Sky index is keyed by name.
    const id = con.id
    const skyItems = skyHere ? sky.get(mobKey(con.mob)) : undefined
    const drops = [...mobDropNames(splitMobDrops(con.knowledge, { common: true })), ...(skyItems?.keys() ?? [])]
    const sig = `${id}|${String(con.ts)}|${String(con.cons)}|${String(drops.length)}|${String(skyItems?.size ?? -1)}|${String(wished.size)}`
    if (sent.current === sig) return
    sent.current = sig
    const needs = needsFor(drops, d, latest.current)
    const msg: ConCardNeedsMsg = {
      id,
      needs: conCardNeeds(drops, {
        quest: needs === null ? undefined : (item) => itemNeedOf(item, needs.plan, needs.epic, needs),
        sky: (item) => skyItems?.get(item),
        wish: (item) => wished.has(sourceItemKey(item))
      })
    }
    window.eq.sendConCardNeeds(msg)
  }, [con, data, sky, skyHere, wished, latest])

  return skyHere ? <SkySource onIndex={setSky} /> : null
}

export default function ConNeedsWatcherRoot(): JSX.Element {
  return <ConNeedsWatcher />
}

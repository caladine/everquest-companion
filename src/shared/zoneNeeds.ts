// shared/zoneNeeds.ts — "NEEDED HERE": everything the player's plans need in the zone they stand in, one short list
// grouped by source (plan 2026-12-22-competitor-features.md W8, queue item 5; owner, 2026-12-22: "Queue it all and
// do it all"). Pure: the callers hand in what the app already holds, and this joins it to one zone.
//
// THE SOURCES, each the app's own rule, never a second copy:
//   quest steps   the Quests tab plan's open steps in this zone, by the Quests tab's own "This zone" rule
//                 (questPlanHere.ts: the step's zones, else its NPC's, aliases through the zone table)
//   drops         every drop of the zone's mobs that a plan still needs, by the con card's "Needed from this mob"
//                 join (conNeeds.ts `dropNeed`: the plan's count, the epic keep list, the Sky tab's targets, the wish
//                 list): the per-mob line and this per-zone list give one answer for one drop
//   Slayer        the counters picked on the Slayer plan with a mob here, by the plan's own zone rows
//                 (slayer/slayerPlan.ts `planZones`)
//   unlocks       an open race, class or deity unlock whose undone line is handed out by an NPC of this zone: a Sky
//                 quest's giver for an `Obtain` line, a task's quests' givers (the caller's `giversOf`)
//
// EASY BY DEFAULT (RULES.md rule 22): the card shows the first rows of each group and counts the rest; an empty zone
// is one quiet line.

import { WHY_ORDER, dropNeed, type ConCardNeed, type ConCardNeedWhy, type ConNeedLookups } from './conNeeds'
import { mobKey } from './mobKey'
import type { QuestGraph } from './quests/questGraphTypes'
import { questPlanHere } from './quests/questPlanHere'
import type { QuestNpcIndex } from './quests/types'
import type { ZoneShort } from './maps'
import { planZones, type MobCap, type PlanZone, type SlayerMob, type SlayerTarget } from './slayer/slayerPlan'
import type { Unlock, UnlockKind, UnlockNeed } from './unlocks/unlocks'

/** One open step of the plan in this zone. */
export interface HereStep {
  key: string
  /** the list view's line ("Give Note + Testimony to Brother Hayle") */
  verb: string
  /** the quest page whose own step it is */
  quest: string
  ready: boolean
}

/** One drop of this zone that a plan still needs, with the mobs here that drop it. */
export interface HereDrop extends ConCardNeed {
  mobs: string[]
}

/** One picked Slayer counter with a mob here. */
export interface HereSlayer {
  id: string
  achievement: string
  /** the requirement line: the kinds of creature that count */
  label: string
  left: number
  /** the mobs here that count toward it, most spawn points first */
  mobs: string[]
}

/** One open unlock with an undone line handed out here. */
export interface HereUnlock {
  kind: UnlockKind
  name: string
  /** the lines' subjects (the item, the task), page order */
  lines: string[]
  /** the NPCs here who hand them out, each once */
  givers: string[]
}

export interface ZoneNeeds {
  steps: HereStep[]
  drops: HereDrop[]
  slayer: HereSlayer[]
  unlocks: HereUnlock[]
}

export const EMPTY_ZONE_NEEDS: ZoneNeeds = { steps: [], drops: [], slayer: [], unlocks: [] }

/** How many rows the whole list holds. */
export function zoneNeedsCount(n: ZoneNeeds): number {
  return n.steps.length + n.drops.length + n.slayer.length + n.unlocks.length
}

/** A zone mob and the names of what it drops (the zone pack's rows; in the Plane of Sky the Sky tab's targets too). */
export interface ZoneNeedsMob {
  name: string
  drops: readonly string[]
}

/** A zone pack mob as this join reads it (shared/zoneLoot.ts `ZoneLootMob`). */
export interface ZonePackMob {
  name: string
  outOfEra: boolean
  drops: readonly { name: string }[]
}

/**
 * The zone's mobs as the drops join reads them: the pack's in-era mobs and their drops, and in the Plane of Sky the
 * items the Sky tab's targets still want from each mob (`sky`: mob key -> item -> the quests wanting it), with the
 * quests by item for the Sky lookup.
 */
export function zoneNeedMobs(pack: readonly ZonePackMob[], sky: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>): { mobs: ZoneNeedsMob[]; skyQuests: Map<string, string[]> } {
  const skyQuests = new Map<string, string[]>()
  const mobs: ZoneNeedsMob[] = []
  for (const m of pack) {
    if (m.outOfEra) continue
    const items = sky.get(mobKey(m.name))
    for (const [item, qs] of items ?? []) skyQuests.set(item, [...new Set([...(skyQuests.get(item) ?? []), ...qs])])
    mobs.push({ name: m.name, drops: [...m.drops.map((d) => d.name), ...(items?.keys() ?? [])] })
  }
  return { mobs, skyQuests }
}

/** The plan's open steps in `here` (the Quests tab's This zone), ready ones first, then the plan's own order. */
export function zoneNeedSteps(graph: QuestGraph | null, here: string, npcs: QuestNpcIndex): HereStep[] {
  if (graph === null) return []
  const kept = questPlanHere(graph, here, npcs).graph
  const out: HereStep[] = []
  for (const n of kept.nodes) {
    if ((n.state !== 'todo' && n.state !== 'ready') || n.kind === 'gate') continue
    out.push({ key: n.key, verb: n.verb, quest: n.own[0] ?? n.qs[0] ?? '', ready: n.state === 'ready' })
  }
  return out.sort((a, b) => Number(b.ready) - Number(a.ready))
}

/** Every drop of the zone a plan still needs, once per item (first spelling), each with its mobs; plan order (quest,
 *  epic, Sky, wish list), then by name. */
export function zoneNeedDrops(mobs: readonly ZoneNeedsMob[], look: ConNeedLookups): HereDrop[] {
  const byItem = new Map<string, { item: string; mobs: string[] }>()
  for (const m of mobs) {
    for (const raw of m.drops) {
      const item = raw.trim()
      const k = item.toLowerCase()
      if (k === '') continue
      const at = byItem.get(k) ?? { item, mobs: [] }
      if (!at.mobs.includes(m.name)) at.mobs.push(m.name)
      byItem.set(k, at)
    }
  }
  const out: HereDrop[] = []
  for (const { item, mobs: by } of byItem.values()) {
    const need = dropNeed(item, look)
    if (need !== undefined) out.push({ ...need, mobs: by })
  }
  return out.sort((a, b) => WHY_ORDER[a.why] - WHY_ORDER[b.why] || a.item.localeCompare(b.item))
}

/** The drop groups' headings, in the card's order: the Sky tab's items lead in the Plane of Sky (the only zone that has
 *  them), then the plan's quest items, the epic keep list's, the wish list. */
const DROP_GROUPS: readonly { why: ConCardNeedWhy; title: string }[] = [
  { why: 'sky', title: 'Sky items' },
  { why: 'quest', title: 'Quest items' },
  { why: 'epic', title: 'Epic items' },
  { why: 'wish', title: 'Wish list' }
]

/** The drops as the card groups them, one group per plan that wants them, empty groups left out. */
export function zoneNeedDropGroups(drops: readonly HereDrop[]): { why: ConCardNeedWhy; title: string; rows: HereDrop[] }[] {
  return DROP_GROUPS.map((g) => ({ ...g, rows: drops.filter((d) => d.why === g.why) })).filter((g) => g.rows.length > 0)
}

/** A picked counter as the Slayer plan rows hold it. */
export interface SlayerPick {
  id: string
  achievement: string
  label: string
  left: number
}

/** The Slayer plan's mobs filed under `zone` (its map stem), joined to the picks by the plan's own zone rows: the card's
 *  Slayer group. Nothing is matched while nothing is picked. */
export function zoneSlayerHere(mobs: readonly SlayerMob[], zone: ZoneShort, picks: readonly (SlayerPick & { target: SlayerTarget })[], cap: MobCap): HereSlayer[] {
  if (picks.length === 0) return []
  const here = mobs.filter((m) => m.places.some((p) => p.short === zone))
  const row = planZones(here, picks.map((p) => p.target), cap).find((z) => z.short === zone)
  return zoneNeedSlayer(picks, row)
}

/** The picked counters with a mob in this zone's plan row (`planZones` for the picks, this zone's row), in pick order. */
export function zoneNeedSlayer(picks: readonly SlayerPick[], zone: Pick<PlanZone, 'mobs'> | undefined): HereSlayer[] {
  if (zone === undefined) return []
  const out: HereSlayer[] = []
  for (const p of picks) {
    if (p.left <= 0) continue
    const mobs = zone.mobs.filter((m) => m.targets.includes(p.id)).map((m) => m.name)
    if (mobs.length > 0) out.push({ id: p.id, achievement: p.achievement, label: p.label, left: p.left, mobs: [...new Set(mobs)] })
  }
  return out
}

/** The open unlocks with an undone line an NPC of this zone hands out. `giversOf` names who hands a line out (the Sky
 *  quest's giver, a task's quests' givers); `mobs` are the zone's mob names. Unlocks the player has are left out. */
export function zoneNeedUnlocks(unlocks: readonly Unlock[], giversOf: (u: Unlock, n: UnlockNeed) => readonly string[], mobs: readonly string[]): HereUnlock[] {
  // a pack row may name a slashed pair ("a moss snake / a large snake"): each name is a mob here
  const here = new Set(mobs.flatMap((m) => m.split(' / ')).map(mobKey))
  const out: HereUnlock[] = []
  for (const u of unlocks) {
    if (u.open) continue
    const at = u.needs.filter((n) => !n.done).map((n) => ({ n, givers: giversOf(u, n).filter((g) => here.has(mobKey(g))) })).filter((x) => x.givers.length > 0)
    if (at.length === 0) continue
    out.push({ kind: u.kind, name: u.name, lines: at.map((x) => x.n.subject), givers: [...new Set(at.flatMap((x) => x.givers))] })
  }
  return out
}

/** The words an unlock family wears on a row. */
export const UNLOCK_KIND_WORD: Readonly<Record<UnlockKind, string>> = { race: 'race', class: 'class', deity: 'deity' }

/** The card's empty state: one quiet line. */
export function zoneNeedsEmpty(zone: string | undefined): string {
  return zone === undefined ? 'Your zone shows here once the log says where you are.' : `Nothing your plans need in ${zone}.`
}

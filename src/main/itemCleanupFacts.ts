// itemCleanupFacts.ts — the facts the Inventory tab's Cleanup needs besides `itemRowFacts` (shared/cleanup/itemFacts.ts
// has the shape and why), off the same committed data: the item's own record, the mob catalogue's drops and marks, and
// the names of the other items. No request.

import type { ItemKnowledge, MobData } from '../shared/types'
import { isNamedMob, isRaidZone, type CleanupItemFacts } from '../shared/cleanup/itemFacts'
import type { ItemSource } from '../shared/itemSources'
import { lineItems } from '../shared/tradeskillKinds'
import { readCorpus } from './data/corpusFiles'
import { itemDbRecords } from './itemLookup'
import { itemKey } from './itemsDb'

type Record_ = Omit<ItemKnowledge, 'cached'>

let RAID_MOBS: ReadonlySet<string> | null = null

/** The mobs the wiki files as raid encounters, by name and by page. */
function raidMobs(): ReadonlySet<string> {
  if (RAID_MOBS !== null) return RAID_MOBS
  const raw: unknown = readCorpus('mobs')
  RAID_MOBS = new Set((raw as MobData).mobs.filter((m) => m.raidTarget === true).flatMap((m) => [m.name.toLowerCase(), m.page.toLowerCase()]))
  return RAID_MOBS
}

/** The raid mob or raid zone among the droppers, in words; undefined when none is one. */
function raidOf(sources: readonly ItemSource[]): string | undefined {
  for (const s of sources) {
    const zone = s.zones.find(isRaidZone)
    const marked = raidMobs().has(s.mob.toLowerCase()) || (s.mobPage !== undefined && raidMobs().has(s.mobPage.toLowerCase()))
    // The Wind Runes' page names the zone itself as the dropper.
    if (!marked && zone === undefined && !isRaidZone(s.mob)) continue
    const at = zone ?? s.zones[0]
    return at === undefined ? s.mob : `${s.mob}, ${at}`
  }
  return undefined
}

interface NamedAlike {
  name: string
  key: string
}
/** `first two words` and `last two words` -> the items that start or end so and that a recipe or a quest takes. */
let ALIKE: { pre: ReadonlyMap<string, NamedAlike[]>; suf: ReadonlyMap<string, NamedAlike[]> } | null = null

const words = (name: string): string[] => name.toLowerCase().split(' ')
const headOf = (w: readonly string[]): string => w.slice(0, 2).join(' ')
const tailOf = (w: readonly string[]): string => w.slice(-2).join(' ')

/** Every item some recipe takes, or can take for a kind of item. */
function ingredientKeys(): ReadonlySet<string> {
  const crafts = Object.values(itemDbRecords()).flatMap((r) => r.craftedBy ?? [])
  return new Set(crafts.flatMap((c) => c.ingredients.flatMap(lineItems).map(itemKey)))
}

/** Its own page gives it a recipe, or a quest that takes it. */
const pageUses = (r: ReturnType<typeof itemDbRecords>[string]): boolean => (r.recipes?.length ?? 0) > 0 || (r.questUses ?? []).some((q) => q.role !== 'reward')

function alike(): NonNullable<typeof ALIKE> {
  if (ALIKE !== null) return ALIKE
  const taken = ingredientKeys()
  const pre = new Map<string, NamedAlike[]>()
  const suf = new Map<string, NamedAlike[]>()
  const push = (map: Map<string, NamedAlike[]>, at: string, it: NamedAlike): void => void (map.get(at)?.push(it) ?? map.set(at, [it]))
  for (const [key, r] of Object.entries(itemDbRecords())) {
    if (!taken.has(key) && !pageUses(r)) continue
    const name = r.name ?? r.page
    const w = words(name)
    if (w.length > 2) push(pre, headOf(w), { name, key })
    if (w.length > 2) push(suf, tailOf(w), { name, key })
  }
  ALIKE = { pre, suf }
  return ALIKE
}

/** An item named alike that has a use. Two-word names only for the rune families ("Rune of ...", "Words of ..."). */
function likeOf(name: string): string | undefined {
  const w = words(name)
  if (w.length < 3 && !/^(?:rune|words) of/i.test(name)) return undefined
  const key = itemKey(name)
  const hit = [...(alike().pre.get(headOf(w)) ?? []), ...(w.length > 2 ? (alike().suf.get(tailOf(w)) ?? []) : [])].find((x) => x.key !== key)
  return hit?.name
}

const COPPER: Readonly<Record<string, number>> = { platinum: 1000, gold: 100, silver: 10, copper: 1 }

/** The window's `Value: 3 gold 5 silver` line, in copper. */
function statedValue(flags: readonly string[]): number | undefined {
  const line = flags.find((f) => /^Value: /i.test(f))
  if (line === undefined) return undefined
  let total = 0
  for (const m of line.matchAll(/(\d+) (platinum|gold|silver|copper)/gi)) total += Number(m[1]) * COPPER[m[2].toLowerCase()]
  return total > 0 ? total : undefined
}

const FOOD = /this is an? .{0,20}(?:meal|snack|drink)|\bfeast\b/i
const has = (flags: readonly string[], re: RegExp): boolean => flags.some((f) => re.test(f))

/** The page's own warning boxes; in the data, not in `ItemKnowledge`. */
const pageNotices = (r: Record_ & { notices?: readonly unknown[] }): number => r.notices?.length ?? 0

/** No icon, no weight or no class line: nobody has filled the page in. */
const isUnfinished = (r: Record_): boolean => r.iconId === undefined || !r.stats?.weight || !r.stats.classes?.length

/** What the page itself says or leaves out. */
function pageFacts(r: Record_): Partial<CleanupItemFacts> {
  const flags = r.stats?.flags ?? []
  const value = statedValue(flags)
  return {
    ...(isUnfinished(r) ? { unfinished: true as const } : {}),
    ...(r.recipesNote !== undefined || pageNotices(r) > 0 ? { oddPage: true as const } : {}),
    ...(FOOD.test(`${flags.join(' ')} ${r.summary ?? ''}`) ? { food: true as const } : {}),
    ...(has(flags, /temporary|no ?rent/i) ? { temporary: true as const } : {}),
    ...(r.quest || has(flags, /^quest/i) ? { questFlag: true as const } : {}),
    ...(has(flags, /no (?:drop|trade)/i) ? { noTrade: true as const } : {}),
    ...(value === undefined ? {} : { value })
  }
}

/** Somewhere the data says the item comes from. */
function isSourced(r: Record_, sources: readonly ItemSource[], rewardOf: readonly string[]): boolean {
  const made = (r.craftedBy?.length ?? 0) > 0 || (r.soldBy?.length ?? 0) > 0 || (r.foraged?.length ?? 0) > 0 || r.foragedCategory === true
  return made || rewardOf.length > 0 || sources.some((s) => s.zones.length > 0)
}

/** The facts for one item; `sources` are its drops from both witnesses (itemRowFacts.ts), `rewardOf` the quests that hand it out. */
export function cleanupFactsOf(name: string, r: Record_, sources: readonly ItemSource[], rewardOf: readonly string[]): CleanupItemFacts {
  const raid = raidOf(sources)
  const like = likeOf(name)
  const lone = sources.length === 1 && isNamedMob(sources[0].mob) ? sources[0].mob : undefined
  return {
    zones: [...new Set(sources.flatMap((s) => s.zones))],
    ...(sources.length === 0 || sources.some((s) => s.zones.length === 0) ? { zonesOpen: true as const } : {}),
    ...(raid === undefined ? {} : { raid }),
    ...(lone === undefined ? {} : { lone }),
    ...(isSourced(r, sources, rewardOf) ? { sourced: true as const } : {}),
    ...(like === undefined ? {} : { like }),
    ...pageFacts(r)
  }
}

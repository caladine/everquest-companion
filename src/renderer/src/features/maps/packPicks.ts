// maps/packPicks.ts — the mobs, NPCs and quests a player adds to the in-game maps by name (owner, 2026-12-27: "manually
// adding only targeted mobs or quests"), and which places each one has. Pure, node-tested; the stored list is packChoices.ts.
//
// A PICK IS A WIKI PAGE, NEVER A POSITION: its places are looked up in the marks the app knows today (packMarkers.ts
// PackSources), so a data refresh moves it and a place nobody knows is said, not invented.
//
// A QUEST'S NPCS are its giver, the NPCs its page lists, and the ones its steps name. A name several NPCs share is the one in
// the quest's own zones; when that is not exactly one, it is said to be unclear.

import type { MobEntry, QuestEntry } from '@shared/types'
import type { QuestDetailIndex, QuestNpcIndex } from '@shared/quests/types'
import { scoreQuery, tokenize } from '../../../../shared/fuzzy'
import { mobRowsNamed } from '../mobs/mobNameIndex'
import { giverNames } from './packQuests'
import type { PackSources } from './packMarkers'

export interface PackPick {
  type: 'npc' | 'quest'
  /** the wiki page */
  page: string
  name: string
}

export const MAX_PICKS = 200
export const pickId = (p: Pick<PackPick, 'type' | 'page'>): string => `${p.type}:${p.page}`

const isPick = (v: unknown): v is PackPick => {
  const { type, page, name } = (v ?? {}) as Partial<PackPick>
  return (type === 'npc' || type === 'quest') && typeof page === 'string' && page !== '' && typeof name === 'string'
}

/** The stored list; an entry that is not one is left out, never the whole list. */
export function parsePicks(raw: string | null): PackPick[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(list) ? withPicks([], list.filter(isPick).map(({ type, page, name }) => ({ type, page, name }))) : []
  } catch {
    return []
  }
}

/** The list with these added at the end, each once, up to MAX_PICKS. */
export function withPicks(list: readonly PackPick[], more: readonly PackPick[]): PackPick[] {
  const by = new Map([...list, ...more].map((p) => [pickId(p), p]))
  return [...by.values()].slice(0, MAX_PICKS)
}

// ---- where a pick is ----------------------------------------------------------------------------------

/** Why an NPC has no mark: its page states no place, names several zones, is left out by the Era choice; the name is no NPC the app
 *  knows, or is several. */
export type NoPlace = 'spot' | 'zones' | 'era' | 'unknown' | 'several'

export interface PickPlaces {
  pick: PackPick
  /** places on the maps, all zones */
  spots: number
  /** where they are, most places first */
  zones: { zone: string; name: string; spots: number }[]
  /** its NPCs, by wiki page */
  pages: string[]
  missing: { name: string; why: NoPlace }[]
}

/** What the quests need to name their NPCs; `details` and `npcs` are empty until the quest data is in. */
export interface PickData {
  catalog: readonly MobEntry[]
  details: QuestDetailIndex
  npcs: QuestNpcIndex
}

type Row = PackSources['zones'][number]['rows'][number]
type Placed = ReadonlyMap<string, { zone: string; name: string; row: Row['row'] }[]>

/** Every NPC row by its wiki page. Worked out once a sources. */
export function rowsByPage(src: PackSources): Placed {
  const by = new Map<string, { zone: string; name: string; row: Row['row'] }[]>()
  for (const { zone, name, rows } of src.zones) {
    for (const { row } of rows) {
      const here = by.get(row.id)
      if (here === undefined) by.set(row.id, [{ zone, name, row }])
      else here.push({ zone, name, row })
    }
  }
  return by
}

/** Everyone a quest names, once each. */
function questNames(q: QuestEntry, details: QuestDetailIndex): string[] {
  const [cell, ...givers] = giverNames(q.giver)
  // the cell itself only when it is one name
  const out = new Set(givers.length === 0 && cell !== undefined ? [cell] : givers)
  for (const n of q.relatedNpcs ?? []) out.add(n)
  for (const { npc } of (details as Partial<QuestDetailIndex>)[q.page]?.steps ?? []) if (npc !== undefined) out.add(npc)
  return [...out]
}

/** The catalog row a quest's name means, or why it is none. */
function questNpc(name: string, q: QuestEntry, { catalog, npcs }: PickData): MobEntry | NoPlace {
  const rows = mobRowsNamed((npcs as Partial<QuestNpcIndex>)[name]?.page ?? name, catalog)
  if (rows.length <= 1) return rows[0] ?? 'unknown'
  const zones = new Set([q.startZone, ...(q.relatedZones ?? [])].flatMap((z) => z?.toLowerCase() ?? []))
  const near: MobEntry[] = []
  for (const m of rows) if (m.zones?.some((z) => zones.has(z.toLowerCase())) === true) near.push(m)
  return near.length === 1 ? near[0] : 'several'
}

/** The NPCs of one pick, and the names that are none the app knows. */
function pickNpcs(pick: PackPick, src: PackSources, data: PickData): { found: { page: string; name: string }[]; missing: PickPlaces['missing'] } {
  if (pick.type === 'npc') return { found: [{ page: pick.page, name: pick.name }], missing: [] }
  const q = src.quests.byPage.get(pick.page)
  if (q === undefined) return { found: [], missing: [{ name: pick.name, why: 'unknown' }] }
  const found = new Map<string, string>()
  const missing: PickPlaces['missing'] = []
  for (const name of questNames(q, data.details)) {
    const m = questNpc(name, q, data)
    if (typeof m === 'string') missing.push({ name, why: m })
    else found.set(m.page, m.name)
  }
  return { found: [...found].map(([page, name]) => ({ page, name })), missing }
}

/** Where one pick is on the maps. */
export function pickPlaces(pick: PackPick, src: PackSources, rows: Placed, data: PickData): PickPlaces {
  const { found, missing } = pickNpcs(pick, src, data)
  const zones = new Map<string, PickPlaces['zones'][number]>()
  for (const { page, name } of found) {
    const here = rows.get(page)
    const placed = here?.filter((r) => r.row.pins.length > 0) ?? []
    if (placed.length === 0) missing.push({ name, why: noPlace(here, page, data) })
    for (const { zone, name: zoneName, row } of placed) {
      const z = zones.get(zone) ?? { zone, name: zoneName, spots: 0 }
      z.spots += row.pins.length
      zones.set(zone, z)
    }
  }
  const list = [...zones.values()].sort((a, b) => b.spots - a.spots)
  return { pick, spots: list.reduce((n, z) => n + z.spots, 0), zones: list, pages: found.map((f) => f.page), missing }
}

function noPlace(here: { row: Row['row'] }[] | undefined, page: string, { catalog }: PickData): NoPlace {
  if (here !== undefined) return here.some((r) => r.row.unattributable) ? 'zones' : 'spot'
  return mobRowsNamed(page, catalog).some((m) => m.page === page) ? 'era' : 'unknown'
}

/** The picked NPCs for `packMarkers`. One picked itself and by a quest is itself. */
export function pickedPages(places: readonly PickPlaces[]): Map<string, 'npc' | 'quest'> {
  const out = new Map<string, 'npc' | 'quest'>()
  for (const { pick, pages } of places) for (const p of pages) if (pick.type === 'npc' || !out.has(p)) out.set(p, pick.type)
  return out
}

// ---- words and search -----------------------------------------------------------------------------------

const WHY: Readonly<Record<NoPlace, string>> = {
  spot: 'the wiki gives no place',
  zones: 'found in several zones, and the wiki does not say which its place is in',
  era: 'left out by your Era choice',
  unknown: 'no page the app knows',
  several: 'several NPCs share the name'
}

/** "3 places in East Commonlands (2) and Freeport", or that there are none. */
export function placesWords({ spots, zones }: Pick<PickPlaces, 'spots' | 'zones'>): string {
  if (spots === 0) return 'No known place, so nothing is drawn.'
  const some = zones.slice(0, 3).map((z) => (zones.length > 1 && z.spots > 1 ? `${z.name} (${String(z.spots)})` : z.name))
  return `${String(spots)} ${spots === 1 ? 'place' : 'places'} in ${some.join(', ')}${zones.length > 3 ? ` and ${String(zones.length - 3)} more zones` : ''}.`
}

/** The NPCs that could not be placed and why, by reason; '' for none. */
export function missingWords(missing: PickPlaces['missing']): string {
  const by = new Map<NoPlace, string[]>()
  for (const { name, why } of missing) by.set(why, [...(by.get(why) ?? []), name])
  return [...by].map(([why, names]) => `Not drawn: ${names.join(', ')} (${WHY[why]}).`).join(' ')
}

/** Quests whose name matches what is typed, best first. */
export function searchQuests(text: string, quests: Iterable<QuestEntry>, limit: number): QuestEntry[] {
  const query = tokenize(text)
  if (query.length === 0) return []
  const hits: { q: QuestEntry; score: number }[] = []
  for (const q of quests) {
    const score = scoreQuery(query, tokenize(q.name))
    if (score !== null) hits.push({ q, score })
  }
  return hits.sort((a, b) => b.score - a.score || a.q.name.localeCompare(b.q.name)).slice(0, limit).map((h) => h.q)
}

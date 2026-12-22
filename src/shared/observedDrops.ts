// shared/observedDrops.ts — the wiki drop database's counts as the wiki's GitHub data pack carries them
// (`observedDrops`, `meta.observedDropsVersion === 1`, since 2026-12-14), committed as
// `src/main/data/observedDrops.json` by the pack import (scripts/eoz-import.mts; the rules in
// scripts/sources/eozImport.ts `importObservedDrops`). Owner, 2026-12-22, the competitor scan's candidate 1 ("do
// whatever you think for now and I'll also review later"; requirements/drop-db-submit.md).
//
// THE SAME NUMBERS AS THE LIVE READ, OFFLINE. The pack's rows are the drop database's own summary, scoped by zone, NPC
// and instance (normal / raid / unknown), each with `totalReports` and each item's `reports`: the same fields the mob
// page's live `action=eqldrops` read gives (shared/wikiDrops.ts), and in the pack `totalReports` is exactly the sum of
// the scope's item reports (measured 2026-12-22: 9,761 of 9,761 scopes). So the figure is a SHARE OF REPORTED LOOT,
// never a chance per kill, and the screen words it as the live read does ("wiki 12%", its hover saying of what). The mob
// page shows the pack's copy, dated, while the live read is off or unreachable, and the live answer when it has one.
//
// THE FILE IS SMALL ON PURPOSE (2.5 MB as plain rows, 0.9 MB here; 2026-12-21 pack): zones and items are lists the scopes point into,
// a scope is `[zone, instance, totalReports, item, reports, item, reports, ...]`, and a pack scope's `difficulty`
// (17 of 9,761 carry one) is folded into its zone and instance by summing. `quantity` is not kept: the share counts
// reports, as the live read does. Main reads it on first use (data/corpusFiles.ts), never at launch.

import { itemTierKey } from './itemStats'
import type { WikiDropRow } from './wikiDrops'

/** The scope's instance, one letter: normal, raid, unknown (the log cannot tell the first two apart). */
export type ObservedInstance = 'n' | 'r' | 'u'

/** One zone/NPC/instance: indexes into the file's `zones` and `items`, the scope's total, then item/reports pairs. */
export type ObservedScope = [zone: number, instance: ObservedInstance, totalReports: number, ...itemReports: number[]]

export interface ObservedDropsFile {
  source: string
  /** The pack's `meta.version` and `meta.generatedAt`: the screen dates the figures by the latter. */
  packVersion: string
  packBuiltAt: string
  /** The pack's `meta.observedDropsVersion` this file was read from. */
  observedDropsVersion: 1
  zones: string[]
  items: string[]
  /** By NPC name as the drop database stores it (first letter upper, shared/wikiDrops.ts `wikiNpcTitle`). */
  npcs: Record<string, ObservedScope[]>
}

const INSTANCE: Readonly<Record<ObservedInstance, string>> = { n: 'normal', r: 'raid', u: 'unknown' }

/** A pack instance as the file stores it; anything not normal or raid is unknown, as the live read reads it. */
export function observedInstance(instance: unknown): ObservedInstance {
  return instance === 'normal' ? 'n' : instance === 'raid' ? 'r' : 'u'
}

/** A scope's item/reports pairs, as index into the file's `items` and the count. */
export function scopeItems(scope: ObservedScope): [item: number, reports: number][] {
  const [, , , ...pairs] = scope
  const out: [number, number][] = []
  for (let i = 0; i + 1 < pairs.length; i += 2) out.push([pairs[i], pairs[i + 1]])
  return out
}

/** One scope as the live read's rows; a scope or row pointing outside the lists, or a count that cannot be a share, gives none. */
function scopeRows(file: ObservedDropsFile, npc: string, scope: ObservedScope): WikiDropRow[] {
  const [z, inst, total] = scope
  const zone = file.zones[z]
  if (zone === undefined || !(total > 0)) return []
  return scopeItems(scope).flatMap(([i, reports]): WikiDropRow[] => {
    const item = file.items[i]
    return item !== undefined && reports > 0 && reports <= total
      ? [{ zone, npc, item, instance: INSTANCE[inst] ?? 'unknown', reports, totalReports: total, contributors: 0 }]
      : []
  })
}

/**
 * The file's scopes for `names` (already folded, `wikiDropsNames`), as the live read's rows, so `wikiDropShares` folds
 * them the one way (zone pick, +N variants, totals). A scope pointing outside the lists is skipped, never guessed at.
 */
export function observedDropRows(file: ObservedDropsFile, names: readonly string[]): WikiDropRow[] {
  return [...new Set(names)].flatMap((npc) => (file.npcs[npc] ?? []).flatMap((scope) => scopeRows(file, npc, scope)))
}

/** One mob's figure for one item on the item page: its reports of the item over all loot reported off it. */
export interface ObservedItemDropper {
  npc: string
  /** reports of this item (its `+N` variants folded in, as the mob page folds them) */
  reports: number
  /** every loot report off this mob, every zone and instance: the share's denominator */
  total: number
  /** the zones it was reported dropping this item in, as the database names them, most reports of it first */
  zones: string[]
}

/** The item page's answer: the mobs the pack's copy has reports of this item off, most reported first, and the pack's date. */
export interface ObservedItemDroppers {
  builtAt: string
  droppers: ObservedItemDropper[]
}

/**
 * Every mob the file has reports of `item` off (`itemTierKey`, so `Gnoll Fang +2` counts as `Gnoll Fang`), each over all
 * loot reported off that mob, most reported first, then by name. Empty when nobody reported it.
 */
export function observedItemDroppers(file: ObservedDropsFile, item: string): ObservedItemDropper[] {
  const key = itemTierKey(item)
  const wanted = new Set<number>()
  file.items.forEach((name, i) => {
    if (itemTierKey(name) === key) wanted.add(i)
  })
  if (wanted.size === 0) return []
  const out: ObservedItemDropper[] = []
  for (const [npc, scopes] of Object.entries(file.npcs)) {
    const total = scopes.reduce((n, sc) => n + sc[2], 0)
    const hits = scopes.flatMap((sc) => scopeItems(sc).filter(([i, n]) => wanted.has(i) && n > 0).map(([, n]) => [file.zones[sc[0]], n] as const))
    const reports = hits.reduce((n, [, r]) => n + r, 0)
    const byZone = new Map<string, number>()
    for (const [zone, n] of hits) if (zone !== undefined) byZone.set(zone, (byZone.get(zone) ?? 0) + n)
    const zones = [...byZone].sort((a, b) => b[1] - a[1]).map(([zone]) => zone)
    if (reports > 0 && total >= reports) out.push({ npc, reports, total, zones })
  }
  return out.sort((a, b) => b.reports - a.reports || a.npc.localeCompare(b.npc))
}

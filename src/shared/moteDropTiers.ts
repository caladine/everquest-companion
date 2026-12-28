// shared/moteDropTiers.ts — the item window's DROP CHANCE: of the kills of a mob, how many dropped this item.
//
// Owner, 2026-12-06: "would be nice to see not just times seen, but also drop chance (times killed vs times
// seen). Obviously for motes of major potential and fragments of major potential you can't get those in a +0
// ... so it's not fair to count kills from them. Only count from the level".
//
// THE RULE (owner, 2026-12-06: "lets leave D2 out, and focus in same level, because it's a super small chance
// from lower, so MAJOR = D4, infinitesimal = D0, etc right?"), on the measurement in
// docs/community/audits/2026-12-06-mote-drop-rates.md (the owner's and Malkil's logs and archives, 47k D0 and
// 46k D4 kills): each difficulty has its own mote tier, D0 Infinitesimal, D1 Minor, D2 Lesser, D3 plain, D4
// Major, and the tiers above Major drop only at D4. A tier's chance counts a mob's kills, and its drops, ONLY at
// its own difficulty (`POTENTIAL_DROP_KINDS`), wherever the mob died: open world, a private instance, a Dungeon
// Crawl (all three print the plain zone name) or a raid instance (`- Group` / `- Solo`, `isRaidZoneLine`): the
// strays a tier below or above (Major at D3, a tenth of D4's rate) are left out of both sides. An ordinary item drops at
// every difficulty, so its chance counts every kill of the mob (Bone Chips from a decaying skeleton: 47% in
// both players' logs). PURE, relative imports (the shared house rule) so the node test runner loads it.

import { isPotentialItem } from './currencyLedger'
import { TIER_SUFFIX } from './levelingGuide'
import { isRaidZoneLine } from './lootPlace'
import { killsInZone } from './zoneTallies'

/**
 * A difficulty, and whether it is a raid instance: `D4` is "X 4 (Refined)" (a Dungeon Crawl at 4 prints the same),
 * `Raid-D4` is "X - Group 4 (Refined)".
 */
export type DropKind = 'D0' | 'D1' | 'D2' | 'D3' | 'D4' | 'Raid-D0' | 'Raid-D1' | 'Raid-D2' | 'Raid-D3' | 'Raid-D4'

/** The drop kind of a zone line as printed. */
export function dropKindOfZone(zone: string): DropKind {
  // the leveling guide's own suffix rule ("Befallen 4 (Refined)" is 4; a raid's " - Solo 3 (Fused)" 3; none is 0)
  const d = `D${TIER_SUFFIX.exec(zone)?.[1] ?? '0'}`
  return (isRaidZoneLine(zone) ? `Raid-${d}` : d) as DropKind
}

const AT = (d: 0 | 1 | 2 | 3 | 4): readonly DropKind[] => [`D${String(d)}`, `Raid-D${String(d)}`] as DropKind[]
const ABOVE_MAJOR = AT(4)

/**
 * The one difficulty each tier counts at, keyed `Mote:Major` / `Fragment:plain` (owner: "MAJOR = D4,
 * infinitesimal = D0, etc"); a raid instance at that difficulty counts too: motes and fragments do drop there (the
 * owner's logs, Aug 12 to Dec 27: 263 motes and 23 fragments at their own difficulty). A tier missing here
 * (Infinite: never seen) counts where Superior does. The audit's per-1,000-kill rates are in the comments.
 */
export const POTENTIAL_DROP_KINDS: Readonly<Record<string, readonly DropKind[]>> = {
  // D0 18.9, Raid-D0 40.7 (strays: D1 1.7, D4 2.7 from low-level mobs)
  'Mote:Infinitesimal': AT(0),
  // D1 23.2, Raid-D1 39.9
  'Mote:Minor': AT(1),
  // D2 20.4, Raid-D2 57.5
  'Mote:Lesser': AT(2),
  // D3 20.0, Raid-D3 98.1
  'Mote:plain': AT(3),
  // D4 49.7, Raid-D4 85.7 (D3 4.3 left out by the owner's word; D2 and D0 one drop each)
  'Mote:Major': ABOVE_MAJOR,
  // D4 4.3, Raid-D4 15.2
  'Mote:Greater': ABOVE_MAJOR,
  // D4 0.6 (29 drops), Raid-D4 4.8
  'Mote:Superior': ABOVE_MAJOR,
  // 1-2 drops each, all D4 or Raid-D4
  'Mote:Grand': ABOVE_MAJOR,
  'Mote:Ascendant': ABOVE_MAJOR,
  // Fragments by the same rule. Measured: Infinitesimal 0.5 per 1,000 at D0; Minor 0.1 per 1,000, seen at D0
  // only (2 drops), so its D1 chance reads "no kills to judge" until one drops there.
  'Fragment:Infinitesimal': AT(0),
  'Fragment:Minor': AT(1),
  'Fragment:Lesser': AT(2),
  'Fragment:plain': AT(3),
  'Fragment:Major': ABOVE_MAJOR,
  'Fragment:Greater': ABOVE_MAJOR,
  'Fragment:Superior': ABOVE_MAJOR,
  'Fragment:Grand': ABOVE_MAJOR
}

/**
 * The highest grade a player can go and farm: Major, at D4, where 5% of kills drop the mote (the rates above). Greater
 * and up drop there too, at a tenth of that and less. Owner, 2026-12-27: "the highest guaranteed drop is fragment or
 * mote of major potential. greater and others CAN drop from mobs but they are rare chance."
 */
export const SURE_DROP_TOP_TIER = 'Major'

const POTENTIAL = /^(mote|fragment) of (?:([a-z]+) )?potential$/i

/** `Mote of Major Potential` -> `Mote:Major`, `Fragment of Potential` -> `Fragment:plain`; else undefined. */
export function potentialTierKey(item: string): string | undefined {
  if (!isPotentialItem(item)) return undefined
  const m = POTENTIAL.exec(item.trim().replace(/ \+\d+$/, ''))
  if (m === null) return undefined
  const family = m[1].toLowerCase() === 'mote' ? 'Mote' : 'Fragment'
  const tier = m[2] === undefined ? 'plain' : m[2][0].toUpperCase() + m[2].slice(1).toLowerCase()
  return `${family}:${tier}`
}

/** The difficulties whose kills a tier's chance counts; undefined for an ordinary item (every kill counts). */
export function potentialDropKinds(item: string): readonly DropKind[] | undefined {
  const key = potentialTierKey(item)
  if (key === undefined) return undefined
  return POTENTIAL_DROP_KINDS[key] ?? ABOVE_MAJOR
}

/** Below this many kills the chance shows as "N of K" with no percent: a few kills make a wild percent. */
export const DROP_CHANCE_MIN_KILLS = 10

export interface DropChance {
  /** the mob's drops of this item that the chance counts */
  n: number
  /** the mob's kills the chance counts */
  k: number
  /** n / k, 0..1, when k reaches DROP_CHANCE_MIN_KILLS */
  p?: number
}

/** One loot line of the item from the mob: its time (which corpse it came off) and the zone it was looted in. */
export interface DropSeen {
  ts?: number
  zone?: string
}

/**
 * Corpses, not lines: two lines of the item in the same second from the same mob are one corpse holding two
 * copies, and the chance is drops per KILL ("N of K kills"), the rule Gaps counts by (gapDrops.addDrop). A
 * line with no time counts alone.
 */
export function corpses(drops: readonly DropSeen[]): number {
  const seen = new Set<number>()
  let untimed = 0
  for (const d of drops) {
    if (d.ts === undefined) untimed++
    else seen.add(d.ts)
  }
  return seen.size + untimed
}

/**
 * The kills of a mob that could have dropped `item`: every kill, or for a mote tier the kills at its own difficulty;
 * `inZone` keeps one zone's (two mobs of one name). Undefined when the record does not place every kill.
 */
export function killsThatCount(
  item: string,
  kill: { count: number; zones?: Readonly<Record<string, number>> },
  inZone?: (zone: string | undefined) => boolean
): number | undefined {
  const kinds = potentialDropKinds(item)
  if (kinds === undefined && inZone === undefined) return kill.count
  const eligible = kinds === undefined ? undefined : new Set<DropKind>(kinds)
  const atTier = (zone: string | undefined): boolean => eligible === undefined || (zone !== undefined && zone !== '' && eligible.has(dropKindOfZone(zone)))
  return killsInZone(kill, (zone) => atTier(zone) && (inZone === undefined || inZone(zone)))
}

/**
 * One mob's chance to drop `item`: the corpses that held it (the item's loot events from that mob, one per
 * corpse) over its kills (the kills module's record of it). Undefined when the kills can't say: no kill seen,
 * kills with no zone to judge a mote's difficulty by, or more drops than kills (kills missing from the log).
 */
export function dropChance(
  item: string,
  drops: readonly DropSeen[],
  kill: { count: number; zones?: Readonly<Record<string, number>> } | undefined
): DropChance | undefined {
  if (kill === undefined || kill.count <= 0 || drops.length === 0) return undefined
  const kinds = potentialDropKinds(item)
  // every kill, the group's too: "every group member has their complete own loot table" (owner, 2026-12-06)
  const k = killsThatCount(item, kill)
  let n: number
  if (kinds === undefined) {
    n = corpses(drops)
  } else {
    // the tier's own difficulty only, on both sides: a drop elsewhere is a stray, left out with its kills
    const eligible = new Set<DropKind>(kinds)
    const at = (zone: string | undefined): boolean => zone !== undefined && zone !== '' && eligible.has(dropKindOfZone(zone))
    n = corpses(drops.filter((d) => at(d.zone)))
  }
  if (k === undefined || k <= 0 || n === 0 || n > k) return undefined
  return k >= DROP_CHANCE_MIN_KILLS ? { n, k, p: n / k } : { n, k }
}

/** "8 of 120 kills": the count behind the chance, on its hover. */
export function dropKillsText(c: DropChance): string {
  return `${String(c.n)} of ${String(c.k)} ${c.k === 1 ? 'kill' : 'kills'}`
}

/** "6.7% of 120 kills", or "3 of 7 kills" when they are too few for a percent: a dropper's chance on the item page. */
export function dropChanceText(c: DropChance): string {
  if (c.p === undefined) return dropKillsText(c)
  const pct = c.p * 100
  const shown = pct >= 10 ? pct.toFixed(0) : pct >= 1 ? pct.toFixed(1) : pct.toFixed(2)
  return `${shown}% of ${String(c.k)} kills`
}

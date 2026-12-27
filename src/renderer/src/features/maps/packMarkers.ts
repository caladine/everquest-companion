// maps/packMarkers.ts — every zone's marks for the in-game map pack (Cartographer.tsx), from what the Zone view draws:
// the succor point, the port landings and the voidling (shared/mapMarkers.ts) and the pane's own mob rows
// (`paneMobRows`), so the pack and the app's map cannot disagree about a place or about which mobs are in era. Pure,
// node-tested.
//
// AN NPC CAN BE SEVERAL KINDS (a merchant who gives a quest), AND IS SHOWN AS THE FIRST OF THEM THAT IS SWITCHED ON, so
// switching quest NPCs off does not take the merchant away. "Named" is the app's one named rule (`isNamed`, the Zone
// map's "Named only") and "unnamed" its article rule (`isCommonMob`, "Hide unnamed"): nothing is judged here.

import type { MobEntry } from '@shared/types'
import type { ZonePort } from '@shared/zoneTravel'
import type { VoidlingSpot } from '@shared/voidlings'
import type { EraAsk } from '../../../../shared/eraView'
import {
  PACK_LAYERS,
  PACK_STYLES,
  PORT_KIND,
  noCounts,
  portLandings,
  succorMarker,
  voidlingMarker,
  type MapMarker,
  type MarkerKind,
  type PackCounts,
  type PackLayer,
  type PackZone
} from '../../../../shared/mapMarkers'
import { isCommonMob } from '../../../../shared/mobNames'
import { isNamed } from '../../../../shared/planner/itemSupply'
import { voidlingsByStem } from '../../../../shared/voidlings'
import { ZONES } from '../../../../shared/zones'
import { paneMobRows, type MobPaneRow } from './mobPins'

export interface PackInput {
  catalog: MobEntry[]
  voidlings: readonly VoidlingSpot[]
  ports: readonly ZonePort[]
  /** names of the NPCs that give a quest, as the quest catalog spells them */
  givers: ReadonlySet<string>
  /** the Maps tab's Era choice */
  era: EraAsk
}

interface SourceRow {
  row: MobPaneRow
  /** what it can be shown as, first choice first */
  kinds: readonly MarkerKind[]
}

/** Everything the pack could hold, before the player's switches: worked out once, read on every switch. */
export interface PackSources {
  zones: { zone: string; name: string; fixed: MapMarker[]; rows: SourceRow[] }[]
  ports: readonly ZonePort[]
  voidlingsNoSpot: number
}

/** More marks than this on one button in one zone is a crowd, worth a word when the player's own additions are among them. */
export const CROWDED = 80

export interface CrowdedZone {
  name: string
  layer: PackLayer
  marks: number
}

export interface PackMarkers {
  zones: PackZone[]
  /** by kind: the spots on the maps for one switched on, the spots it would add for one switched off */
  counts: PackCounts
  /** switched on, but with no spot to put on a map; `unsure`: NPCs of several zones, whose page does not say which one its spot is in */
  noSpot: { voidlings: number; ports: number; mobs: number; unsure: number }
  /** busiest first */
  crowded: CrowdedZone[]
}

const GUARD = /^(guard|sentry|sentinel|watchman|deputy)\s/i

/** A shopkeeper, a banker or a guildmaster, by the wiki page's own word; null for anyone else. */
function townKind(m: MobEntry): MarkerKind | null {
  if (m.merchant === true || m.class === 'Merchant') return 'merchant'
  if (m.class === 'Banker') return 'banker'
  return m.class?.startsWith('GM ') === true ? 'guildmaster' : null
}

function lootKind(m: MobEntry): MarkerKind | null {
  if (m.raidTarget === true) return 'named'
  if ((m.drops ?? []).length === 0) return null
  return isNamed(m.name) ? 'named' : 'other'
}

/** What an NPC can be shown as, first choice first; never empty. */
export function mobMarkerKinds(m: MobEntry, givers: ReadonlySet<string>): MarkerKind[] {
  const town = townKind(m)
  // "a gnome merchant" is a merchant first, and unnamed when merchants are off
  if (isCommonMob(m.name)) return [...(givers.has(m.name) ? (['quest'] as const) : []), ...(town === null ? [] : [town]), m.raidTarget === true ? 'named' : 'unnamed']
  const guard = town === null && GUARD.test(m.name)
  const kinds = [givers.has(m.name) ? 'quest' : null, town, guard ? 'guard' : null, lootKind(m), (m.relatedQuests ?? []).length > 0 ? 'quest' : null] as const
  const out = [...new Set(kinds.filter((k) => k !== null))]
  // a guard with loot is a guard: it is a mob only when guards are not what the player looks at, which nobody asked for
  const cut = guard ? out.slice(0, out.indexOf('guard') + 1) : out
  return cut.length === 0 ? ['townsfolk'] : cut
}

function mobLabel(row: MobPaneRow, kind: MarkerKind): string {
  if (kind === 'quest') return `${row.name} (quest)`
  if (kind === 'banker' || kind === 'guildmaster') return `${row.name} (${row.entry.class ?? ''})`
  return PACK_STYLES[kind].layer === 2 && row.level !== undefined ? `${row.name} (${row.level})` : row.name
}

export function packSources({ catalog, voidlings, ports, givers, era }: PackInput): PackSources {
  const spots = voidlingsByStem(voidlings)
  let voidlingsNoSpot = 0
  for (const v of voidlings) if (v.loc === undefined) voidlingsNoSpot += 1
  return {
    ports,
    voidlingsNoSpot,
    zones: ZONES.map(({ short, name }) => {
      const fixed: MapMarker[] = []
      for (const m of [succorMarker(short), voidlingMarker(spots.get(short))]) if (m !== null) fixed.push(m)
      return { zone: short, name, fixed, rows: paneMobRows(name, catalog, { era, commons: true }).map((row) => ({ row, kinds: mobMarkerKinds(row.entry, givers) })) }
    })
  }
}

type Zone = PackSources['zones'][number]

/** The ports of the kinds switched on, and how many of them state no landing. */
function portsOn(ports: readonly ZonePort[], on: ReadonlySet<MarkerKind>): { ports: ZonePort[]; noSpot: number } {
  const out: { ports: ZonePort[]; noSpot: number } = { ports: [], noSpot: 0 }
  for (const p of ports) {
    if (!on.has(PORT_KIND[p.via])) continue
    out.ports.push(p)
    if (p.at === undefined) out.noSpot += 1
  }
  return out
}

/** Every place mark the zone could have, counted by kind. */
function countPlaces({ zone, fixed }: Zone, ports: readonly ZonePort[], counts: PackCounts): void {
  for (const m of [...portLandings(ports, zone).map((l) => l.marker), ...fixed]) for (const k of [m.kind, ...(m.also ?? [])]) counts[k] += 1
}

/** The zone's mob rows as marks, each counted under the kind it is shown as, or could be. */
function mobMarkers(rows: readonly SourceRow[], on: ReadonlySet<MarkerKind>, out: PackMarkers, lost: Map<string, boolean>): MapMarker[] {
  const marks: MapMarker[] = []
  for (const { row, kinds } of rows) {
    const at = kinds.findIndex((k) => on.has(k))
    for (const k of at < 0 ? kinds : kinds.slice(0, at + 1)) out.counts[k] += row.pins.length
    if (at < 0) continue
    const kind = kinds[at]
    if (row.pins.length === 0) lost.set(row.id, row.unattributable)
    for (const { x, y, z } of row.pins) marks.push({ kind, x, y, ...(z === undefined ? {} : { z }), label: mobLabel(row, kind) })
  }
  return marks
}

/** The places magic puts you (`ports`: those switched on), and the voidling: one mark each. */
function placeMarkers({ zone, fixed }: Zone, ports: readonly ZonePort[], on: ReadonlySet<MarkerKind>): MapMarker[] {
  const marks = portLandings(ports, zone).map((l) => l.marker)
  for (const m of fixed) if (on.has(m.kind)) marks.push(m)
  return marks
}

/** Only a button the player added a default-off kind to: the default choice is ours, not news to them. */
function crowdedIn(name: string, markers: readonly MapMarker[]): CrowdedZone[] {
  const out: CrowdedZone[] = []
  for (const layer of PACK_LAYERS) {
    const spots = new Set<string>()
    let added = false
    for (const { kind, x, y } of markers) {
      if (PACK_STYLES[kind].layer !== layer) continue
      spots.add(`${String(Math.round(x))},${String(Math.round(y))}`)
      added ||= PACK_STYLES[kind].off === true
    }
    if (added && spots.size > CROWDED) out.push({ name, layer, marks: spots.size })
  }
  return out
}

/** The marks for the kinds switched on. */
export function packMarkers(src: PackSources, kinds: readonly MarkerKind[]): PackMarkers {
  const on = new Set(kinds)
  const out: PackMarkers = { zones: [], counts: noCounts(), noSpot: { voidlings: 0, ports: 0, mobs: 0, unsure: 0 }, crowded: [] }
  if (on.has('voidling')) out.noSpot.voidlings = src.voidlingsNoSpot
  const mine = portsOn(src.ports, on)
  out.noSpot.ports = mine.noSpot
  // by page: an NPC of three zones is a row in each
  const lost = new Map<string, boolean>()
  for (const z of src.zones) {
    countPlaces(z, src.ports, out.counts)
    const markers = [...placeMarkers(z, mine.ports, on), ...mobMarkers(z.rows, on, out, lost)]
    if (markers.length === 0) continue
    out.zones.push({ zone: z.zone, markers })
    out.crowded.push(...crowdedIn(z.name, markers))
  }
  for (const unsure of lost.values()) out.noSpot[unsure ? 'unsure' : 'mobs'] += 1
  out.crowded.sort((a, b) => b.marks - a.marks)
  return out
}

/** A short stamp of the marks (FNV-1a over their text), kept with the pack: another stamp means the app now knows other marks. */
export function packKey(zones: readonly PackZone[]): string {
  let h = 0x811c9dc5
  const text = JSON.stringify(zones)
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return `${String(text.length)}-${(h >>> 0).toString(16)}`
}

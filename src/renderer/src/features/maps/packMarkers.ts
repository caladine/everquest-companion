// maps/packMarkers.ts — every zone's marks for the in-game map pack (GenerateMaps.tsx), from what the Zone view draws:
// the succor point, the port landings and the voidling (shared/mapMarkers.ts) and the pane's own mob rows (`mobRows`), so
// the pack and the app's map cannot disagree about a place or about which mobs are in era. Pure, node-tested.
//
// THE MOBS ARE SORTED INTO WHAT A PLAYER LOOKS FOR, because the game has three layer buttons and no hover: named mobs with
// loot on one, quest givers, merchants, bankers and guildmasters on another. Guards and townsfolk with no loot, no shop
// and no quest are left out and counted: they are most of a city and hide the rest.

import type { MobEntry } from '@shared/types'
import type { ZonePort } from '@shared/zoneTravel'
import type { VoidlingSpot } from '@shared/voidlings'
import type { EraAsk } from '../../../../shared/eraView'
import { portLandings, succorMarker, voidlingMarker, type MapMarker, type MarkerKind, type PackZone } from '../../../../shared/mapMarkers'
import { voidlingsByStem } from '../../../../shared/voidlings'
import { ZONES } from '../../../../shared/zones'
import { mobRows, type MobPaneRow } from './mobPins'

export interface PackInput {
  catalog: MobEntry[]
  voidlings: readonly VoidlingSpot[]
  ports: readonly ZonePort[]
  /** names of the NPCs that give a quest, as the quest catalog spells them */
  givers: ReadonlySet<string>
  /** the Maps tab's Era choice */
  era: EraAsk
}

export interface PackMarkers {
  zones: PackZone[]
  /** known, but with no spot to put on a map */
  noSpot: { voidlings: number; ports: number; mobs: number }
  /** guards and townsfolk left out on purpose */
  townsfolk: number
}

const GUARD = /^(guard|sentry|sentinel|watchman|deputy)\s/i

/** A shopkeeper, a banker or a guildmaster, by the wiki page's own word; null for anyone else. */
function townKind(m: MobEntry): MarkerKind | null {
  if (m.merchant === true || m.class === 'Merchant') return 'merchant'
  return m.class === 'Banker' || m.class?.startsWith('GM ') === true ? 'service' : null
}

/** What a mob row is on the pack, or null for one that is only a guard or a townsperson. */
export function mobMarkerKind(m: MobEntry, givers: ReadonlySet<string>): MarkerKind | null {
  if (givers.has(m.name)) return 'quest'
  const town = townKind(m)
  if (town !== null || GUARD.test(m.name)) return town
  if (m.raidTarget === true || (m.drops ?? []).length > 0) return 'named'
  return (m.relatedQuests ?? []).length > 0 ? 'quest' : null
}

function mobLabel(row: MobPaneRow, kind: MarkerKind): string {
  if (kind === 'quest') return `${row.name} (quest)`
  if (kind === 'service') return `${row.name} (${row.entry.class ?? ''})`
  return kind === 'named' && row.level !== undefined ? `${row.name} (${row.level})` : row.name
}

/** The zone's mob rows as marks; what gets none is counted on `out`. */
function mobMarkers(rows: readonly MobPaneRow[], givers: ReadonlySet<string>, out: PackMarkers): MapMarker[] {
  return rows.flatMap((row) => {
    const kind = mobMarkerKind(row.entry, givers)
    if (kind === null) out.townsfolk += 1
    else if (row.pins.length === 0) out.noSpot.mobs += 1
    if (kind === null) return []
    return row.pins.map(({ x, y, z }) => ({ kind, x, y, ...(z === undefined ? {} : { z }), label: mobLabel(row, kind) }))
  })
}

export function packMarkers({ catalog, voidlings, ports, givers, era }: PackInput): PackMarkers {
  const spots = voidlingsByStem(voidlings)
  const out: PackMarkers = { zones: [], noSpot: { voidlings: 0, ports: 0, mobs: 0 }, townsfolk: 0 }
  for (const v of voidlings) if (v.loc === undefined) out.noSpot.voidlings += 1
  for (const p of ports) if (p.at === undefined) out.noSpot.ports += 1
  for (const { short, name } of ZONES) {
    const markers = portLandings(ports, short).map((l) => l.marker)
    for (const m of [succorMarker(short), voidlingMarker(spots.get(short))]) if (m !== null) markers.push(m)
    markers.push(...mobMarkers(mobRows(name, catalog, undefined, era), givers, out))
    if (markers.length > 0) out.zones.push({ zone: short, markers })
  }
  return out
}

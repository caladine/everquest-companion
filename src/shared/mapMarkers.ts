// shared/mapMarkers.ts — THE APP'S OWN MARKS ON A ZONE'S MAP, one source for both places that draw them: the Maps tab's
// Zone view (MapSuccorMark, MapVoidlingMark, MapPortMarks) and the in-game map pack (`main/maps/communityPack.ts`; owner,
// 2026-12-27: "in game they could select a map that has all our stuff that would be on a zone map").
//
// A MARK HAS A PLACE THE APP REALLY KNOWS, OR IT IS NOT MADE. Nothing here falls back to a zone's middle: a voidling with
// no /loc and a port whose spell states no landing give null, and the pack counts them.
//
// Pure, relative imports: main, the renderer and the node tests all read it.

import type { MapBounds, MapLayer, ZoneShort } from './maps'
import { mapFromLoc, onMap } from './mapLoc'
import { succorPointOf, succorSpot } from './succor'
import type { VoidlingSpot } from './voidlings'
import type { ZonePort } from './zoneTravel'

export type MarkerKind = 'succor' | 'port' | 'voidling' | 'named' | 'quest' | 'merchant' | 'service'

export interface MapMarker {
  kind: MarkerKind
  /** map-file coordinates (`mapFromLoc`) */
  x: number
  y: number
  /** the height, only when the source states one */
  z?: number
  /** plain words, spaces and all; the pack's writer turns them into a map label */
  label: string
}

/** How the in-game pack writes a kind of mark. */
export interface PackStyle {
  /** the game's layer button: 1 getting around, 2 mobs, 3 town */
  layer: Exclude<MapLayer, 0>
  rgb: readonly [number, number, number]
  size: 1 | 2 | 3
  /** what the app calls it when it says how many it wrote, one and many */
  words: readonly [string, string]
}

/**
 * THE COLOURS ARE MID-TONES ON PURPOSE: the game draws its map on a light or a dark ground by UI skin, and each of these
 * keeps a contrast of 2.5 or more against both (tests/mapMarkers.test.mts). Purple is the game's own zone lines'.
 */
export const PACK_STYLES: Readonly<Record<MarkerKind, PackStyle>> = {
  succor: { layer: 1, rgb: [0, 105, 110], size: 3, words: ['succor point', 'succor points'] },
  port: { layer: 1, rgb: [40, 80, 230], size: 2, words: ['port landing', 'port landings'] },
  voidling: { layer: 1, rgb: [190, 0, 60], size: 3, words: ['voidling', 'voidlings'] },
  named: { layer: 2, rgb: [160, 70, 0], size: 2, words: ['named mob spot', 'named mob spots'] },
  quest: { layer: 3, rgb: [110, 90, 0], size: 2, words: ['quest NPC spot', 'quest NPC spots'] },
  merchant: { layer: 3, rgb: [0, 110, 0], size: 1, words: ['merchant spot', 'merchant spots'] },
  service: { layer: 3, rgb: [90, 90, 90], size: 1, words: ['banker or guildmaster spot', 'banker and guildmaster spots'] }
}

export const MARKER_KINDS = Object.keys(PACK_STYLES) as MarkerKind[]

/** The zone's succor point, or null when the wiki states none. */
export function succorMarker(zone: ZoneShort): MapMarker | null {
  const p = succorPointOf(zone)
  if (p === undefined) return null
  return { kind: 'succor', ...succorSpot(p), ...(p.loc[2] === undefined ? {} : { z: p.loc[2] }), label: 'Succor' }
}

/** The zone's voidling at the best /loc known (your log, the wiki, the shipped seed), or null when none has one. */
export function voidlingMarker(spot: VoidlingSpot | undefined): MapMarker | null {
  if (spot?.loc === undefined) return null
  const [ns, ew, z] = spot.loc
  return { kind: 'voidling', ...mapFromLoc({ ns, ew, z }), label: spot.raids.length === 1 ? `Voidling: ${spot.raids[0]}` : 'Voidling' }
}

/** One spot a zone's ports land on, with the ports that do. */
export interface PortLanding {
  marker: MapMarker
  ports: ZonePort[]
}

const VIA_WORD = { druid: 'Druid', wizard: 'Wizard', item: 'Item' } as const

/** Where the zone's ports land, one per spot: "Druid port", "Druid / Wizard port". A port that states no spot is left out,
 *  and with `bounds` one outside the zone's drawing. */
export function portLandings(ports: readonly ZonePort[], zone: ZoneShort, bounds?: MapBounds): PortLanding[] {
  const by = new Map<string, ZonePort[]>()
  for (const p of ports) {
    if (p.zone !== zone || p.at === undefined || (bounds !== undefined && !onMap(p.at, bounds))) continue
    const key = `${String(Math.round(p.at.x))},${String(Math.round(p.at.y))}`
    by.set(key, [...(by.get(key) ?? []), p])
  }
  return [...by.values()].flatMap((here) => {
    const at = here[0].at
    if (at === undefined) return []
    const vias = (['druid', 'wizard', 'item'] as const).filter((v) => here.some((p) => p.via === v))
    return [{ marker: { kind: 'port' as const, ...at, label: `${vias.map((v) => VIA_WORD[v]).join(' / ')} port` }, ports: here }]
  })
}

// ---- the pack request and its answer (maps:generatePack) -------------------------------------------

/** One zone's marks, as the renderer sends them. */
export interface PackZone {
  zone: ZoneShort
  markers: MapMarker[]
}

/** Every reason a pack is not written, for the player's words (`packWords.ts`). */
export type PackRefusal =
  | 'bad-request'
  | 'busy'
  | 'no-maps-folder'
  | 'no-game-maps'
  | 'foreign-folder'
  | 'no-permission'
  | 'write-failed'

export type PackCounts = Record<MarkerKind, number>

export type PackResult =
  | {
      ok: true
      /** the folder's name in the game's map list, and its full path */
      name: string
      dir: string
      /** an earlier pack was there and was replaced */
      again: boolean
      zones: number
      /** marks written, by kind */
      counts: PackCounts
      /** marks left out: outside the zone's drawing, or in a zone the game has no map for */
      offMap: number
      noMap: number
      /** files in the folder the player changed (or put there), left as they are */
      kept: string[]
      /** files that could not be written */
      failed: string[]
    }
  | { ok: false; reason: PackRefusal; dir?: string }

export const noCounts = (): PackCounts => Object.fromEntries(MARKER_KINDS.map((k) => [k, 0])) as PackCounts

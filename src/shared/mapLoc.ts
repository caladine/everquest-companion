// shared/mapLoc.ts — the one `/loc` to map-file conversion, for every reader: the Maps tab (`mapGeometry.ts` re-exports
// it), the succor points, the ports' landing spots and the in-game map pack (`mapMarkers.ts`). Pure, no value imports.

import type { MapBounds } from './maps'

/**
 * A `/loc` reading as the game prints it: (North/South, West/East, Elevation).
 *
 * EQ's world axes grow larger to the WEST and to the NORTH, so `/loc` is neither x-first nor
 * sign-aligned with the map file. (The plan said "West and South" and the South half was wrong —
 * that single word is the whole of JOS-65; see `mapGeometry.project`.)
 */
export interface EqLoc {
  /** first number printed by /loc — North/South. */
  ns: number
  /** second number printed by /loc — West/East. */
  ew: number
  /** third number printed by /loc — elevation. NEVER negated. */
  z: number
}

/** A point in map-file coordinates. */
export interface MapCoord {
  x: number
  y: number
  z: number
}

/**
 * `/loc` → map-file coordinates: **mapX = -(W/E), mapY = -(N/S), mapZ = elevation.**
 *
 * Worked check, Yther Ore's canonical example: `/loc (155, -411, 15)` is written in a map file
 * as `P 411, -155, 15` — which is exactly this.
 *
 * This negation is already BAKED INTO THE FILE, so nothing at render time repeats it: in map
 * coordinates x grows EAST and y grows SOUTH — the screen's own two directions — so `project` is
 * a pure scale-and-translate and negates nothing.
 *
 * The SIGNS here are independently evidenced and unchanged by JOS-65: `mobPins.ts` measured this
 * transform against 7,423 wiki-stated coordinates across 119 mapped zones and it put 99.4% of
 * them inside their zone's own extent, a median 14.8 map units from the nearest wall. What JOS-65
 * corrected was the belief about which way the RESULT points, not the arithmetic that produces it.
 */
export function mapFromLoc(loc: EqLoc): MapCoord {
  return { x: -loc.ew, y: -loc.ns, z: loc.z }
}

/** The exact inverse of `mapFromLoc` — map-file coordinates back to what `/loc` would print. */
export function locFromMap(p: MapCoord): EqLoc {
  return { ns: -p.y, ew: -p.x, z: p.z }
}

/** Is the spot inside the map's drawing, with a little room for one on the edge? One off it is not drawn anywhere. */
export function onMap(s: { x: number; y: number }, b: MapBounds): boolean {
  const pad = 0.05 * Math.max(b.maxX - b.minX, b.maxY - b.minY)
  return s.x >= b.minX - pad && s.x <= b.maxX + pad && s.y >= b.minY - pad && s.y <= b.maxY + pad
}

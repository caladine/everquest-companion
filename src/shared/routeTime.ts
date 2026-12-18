// routeTime.ts — HOW LONG A PORT ROUTE TAKES ON FOOT, estimated off the zone maps.
//
// Owner, 2026-12-16, on Chardok's Closest port row, which listed only "Port to The Dreadlands → walk to The Burning
// Wood → walk to Chardok": "why didn't this say Skyfire Mountains > The Burning Woods > Chardok also?", then "much
// faster [via Skyfire], The Dreadlands is a HUGE zone and the port is at the OPPOSITE side of the zone". Counting
// zones calls the two routes equal (two walks each); the maps say otherwise. So each route gets a distance:
//
//   in the landing zone, from where the port lands (the spell's own coordinates, `main/zonePorts.landingSpot`) to the
//   zone line toward the next zone (its label on the map, `ZoneExit.at`); in each zone after, from the zone line you
//   came in by to the one you leave by; nothing in the zone you are going to (you have arrived).
//
// Straight lines between map points, the nearest pair where a seam is labelled twice: walls, hills and water only make
// the trip longer, so this is a floor and the card says "~". A leg with a zone line the map does not place has no
// estimate, and the route ranks by its zone count (the caller's fallback). A port with no stated landing starts from
// the middle of its zone's zone lines, and the estimate says the landing spot is unknown. Where casts land in
// different spots (the druid ring and the wizard spires) the nearest is taken. Measured on the owner's maps
// (2026-12-16), into Chardok: via The Dreadlands 20,618 units (8,491 from the druid ring to the Burning Wood line, then
// 12,127 across The Burning Wood), 8:49 at run 39/s; via Skyfire 8,727 units (2,570 + 6,157), 3:44.
//
// PICK DIFFICULTY (fork issue #42, 2026-12-18: "port to Skyfire, go to Burning Woods, Pick Difficulty which puts you by
// the DL zoneline"): creating an instance of the zone you stand in puts you at its succor point (shared/succor.ts).
// Given the points, a leg may start there instead, when that is shorter by more than the load: PICK_COST_UNITS. Pure.

import type { Landing, MapSpot, ZoneGraph } from './zoneTravel'
import type { ZoneShort } from './maps'
import { succorSpot, type SuccorPoint } from './succor'
import { RUN_UPS } from './zoneSize'

export interface RouteLeg {
  zone: ZoneShort
  /** straight-line map units walked in this zone; with `pick`, from the succor point, plus PICK_COST_UNITS */
  units: number
  /** Pick Difficulty first: this leg starts at the zone's succor point */
  pick?: SuccorPoint
}

/**
 * What a Pick Difficulty (`/pickzone`) costs, in map units: the pick and its load screen, counted as 20 s (the load
 * alone, LOADING to the tiered zone line, is 10 to 19 s, median 12, over 56 in the owner's live log, 2026-12-18), at
 * run speed (39 units a second, the Stats window's reading; shared/zoneSize.ts). The hop is taken only when it saves
 * more than this. A pick waits about five minutes after the last one (MEASURED.md, "A pick or a step into the
 * instance": none under 296 s apart), so a route takes at most one: the one that saves the most.
 */
export const PICK_SECONDS = 20
export const PICK_COST_UNITS = PICK_SECONDS * RUN_UPS

/** A zone's succor point, or undefined: where Pick Difficulty would put you (shared/succor.succorPointOf). */
export type SuccorAt = (zone: ZoneShort) => SuccorPoint | undefined

export interface RouteEstimate {
  /** the legs summed */
  units: number
  legs: RouteLeg[]
  /** no port landing here states its coordinates: the first leg starts from the middle of the zone's zone lines */
  landingGuessed: boolean
}

/** Where the map labels the seam from `from` into `to`, in `from`'s map coordinates; [] when it labels none. */
export function seamSpots(graph: ZoneGraph, from: ZoneShort, to: ZoneShort): MapSpot[] {
  return (graph.get(from) ?? []).filter((e) => e.zone === to).flatMap((e) => e.at ?? [])
}

const dist = (a: MapSpot, b: MapSpot): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The shortest straight line between any of `a` and any of `b`; null when either is empty. */
function nearest(a: readonly MapSpot[], b: readonly MapSpot[]): number | null {
  let best: number | null = null
  for (const p of a) for (const q of b) best = Math.min(best ?? Infinity, dist(p, q))
  return best
}

/** The middle of a zone's labelled zone lines: the stand-in for a landing spot nobody states. */
function middleOf(graph: ZoneGraph, zone: ZoneShort): MapSpot[] {
  const spots = (graph.get(zone) ?? []).flatMap((e) => e.at ?? [])
  if (spots.length === 0) return []
  return [{ x: spots.reduce((s, p) => s + p.x, 0) / spots.length, y: spots.reduce((s, p) => s + p.y, 0) / spots.length }]
}

/** The estimate for one landing's route, or null when a zone line on the way is not on its map. With `succor`, a
 *  leg starts at its zone's succor point (Pick Difficulty) when that is shorter by more than the load. */
export function landingEstimate(landing: Landing, graph: ZoneGraph, succor?: SuccorAt): RouteEstimate | null {
  const zones = [landing.zone, ...landing.path.map((s) => s.zone)]
  const stated = [...landing.wizard, ...landing.druid, ...landing.items].flatMap((p) => (p.at === undefined ? [] : [p.at]))
  const landingGuessed = stated.length === 0
  let entry: MapSpot[] = landingGuessed ? middleOf(graph, landing.zone) : stated
  const legs: RouteLeg[] = []
  let best: { at: number; leg: RouteLeg; saves: number } | null = null
  for (let i = 0; i < zones.length - 1; i++) {
    const zone = zones[i]
    if (i > 0) entry = seamSpots(graph, zone, zones[i - 1])
    const exit = seamSpots(graph, zone, zones[i + 1])
    const units = nearest(entry, exit)
    if (units === null) return null
    legs.push({ zone, units })
    const pick = pickLeg(zone, units, exit, succor)
    if (pick !== null && (best === null || units - pick.units > best.saves)) best = { at: i, leg: pick, saves: units - pick.units }
  }
  if (best !== null) legs[best.at] = best.leg
  return { units: legs.reduce((s, l) => s + l.units, 0), legs, landingGuessed }
}

/** The leg from the zone's succor point, when Pick Difficulty there beats walking `units` by more than its load. */
function pickLeg(zone: ZoneShort, units: number, exit: readonly MapSpot[], succor: SuccorAt | undefined): RouteLeg | null {
  const point = succor?.(zone)
  if (point === undefined) return null
  const from = nearest([succorSpot(point)], exit)
  if (from === null || from + PICK_COST_UNITS >= units) return null
  return { zone, units: from + PICK_COST_UNITS, pick: point }
}

/** "3:45" for `units` at `ups` units a second. */
export function clockOf(units: number, ups: number): string {
  const s = Math.round(units / ups)
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`
}

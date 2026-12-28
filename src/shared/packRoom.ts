// shared/packRoom.ts — ROOM FOR THE LABELS OF THE IN-GAME MAPS: where the names stand when many marks are close together. Pure.
//
// THE GAME PRINTS EVERY LABEL WHOLE AT ONE TEXT SIZE, whatever the zoom, so a town seen whole has more names than room. No name is left
// out here for that: each takes the place that covers the others least, with a line back to its mark (packLabels.ts draws it). Judged
// with the whole zone in view, the worst case: the marks part when the map is zoomed in and the words do not grow.

import type { MapBounds, MapPoint } from './maps'

type Words = Pick<MapPoint, 'x' | 'y' | 'size' | 'label'>

/** A label that may move, its mark's spot, and the height it stands at over it. */
export interface RoomLabel extends Words {
  at: { x: number; y: number }
  home: number
}

/** The map window this many pixels long, the whole zone in it: what the labels are given room for. */
const WINDOW_PX = 640
/** The game's label heights as the app draws them, by size. */
const LABEL_PX = { 1: 10, 2: 12, 3: 14 } as const
const CHAR_W = 0.55
/** No line is longer than this many of its label's rows, however it leans. */
const FAR = 6
/** How far off, in rows, a label may stand from where it would with nothing in the way. */
const ROWS = Array.from({ length: 2 * FAR }, (_, i) => (i + 1) / 2)
/** How far off straight up or down a line leans, in degrees: a little, or more where that is better. */
const LEANS = [20, 35, 50].map((deg) => (deg * Math.PI) / 180)
/** Two lines closer than this, in the window's pixels, would read as one. */
const APART_PX = 2
/** Times every label is asked again, once all have a place. It ends sooner when none moves. */
const ROUNDS = 8

/**
 * What makes a place worse. `touch`, a name that runs into another at all, and `covered`, that much more when the smaller of the two is
 * wholly covered: counting only how many names meet moved piles into pairs and left as many unreadable. `cut`, a name moved past the
 * window's edge. `through`, a line through a name. `row`, each row of the line's length, dear because the line grows when the map is zoomed in
 * and leaves the name far from its mark. `lean`, each step of its lean.
 */
const COST = { touch: 0.5, covered: 3, cut: 1, through: 0.1, row: 0.3, lean: 0.05 }

export interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Where the words stand over a label's point, in label heights: the game sets them centred above a small arrow whose tip is the point
 *  (its map window, 2026-12-27). */
export const LABEL_LIFT = 1.15

/** Map units in a pixel, the whole zone in the window. */
const roomUnit = (b: MapBounds): number => Math.max(b.maxX - b.minX, b.maxY - b.minY) / WINDOW_PX

/** The room a label's words take, in map units. */
function boxOf(p: Words, unit: number): Box {
  const px = LABEL_PX[p.size]
  const half = (p.label.length * px * CHAR_W * unit) / 2
  const mid = p.y - LABEL_LIFT * px * unit
  return { x0: p.x - half, x1: p.x + half, y0: mid - px * 0.55 * unit, y1: mid + px * 0.55 * unit }
}

const hit = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
const areaOf = (b: Box): number => (b.x1 - b.x0) * (b.y1 - b.y0)

/** What two names in each other's way cost: more, the more of the smaller one is covered. */
function clash(a: Box, b: Box): number {
  if (!hit(a, b)) return 0
  const shared = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) }
  return COST.touch + (COST.covered * areaOf(shared)) / Math.min(areaOf(a), areaOf(b))
}

type End = readonly [number, number]
/** The line from a mark to its label. */
export type Lead = readonly [End, End]

/** Which side of the line a-b the point c is on: over 0, under 0, or 0 on it. */
const sideOf = ([a, b]: Lead, c: End): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function distTo([a, b]: Lead, c: End): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.sqrt((a[0] + t * dx - c[0]) ** 2 + (a[1] + t * dy - c[1]) ** 2)
}

/** Do two lines cross, or does one end so near the other that they read as one? Two from the same spot may part ways. */
const tangled = (a: Lead, b: Lead, apart: number): boolean =>
  (sideOf(a, b[0]) * sideOf(a, b[1]) < 0 && sideOf(b, a[0]) * sideOf(b, a[1]) < 0) || distTo(a, b[1]) < apart || distTo(b, a[1]) < apart

/** Does the line go through the box? Their extents are known to meet: it does unless all four corners are on one side of it. */
function through(lead: Lead, b: Box): boolean {
  const left = [sideOf(lead, [b.x0, b.y0]), sideOf(lead, [b.x1, b.y0]), sideOf(lead, [b.x0, b.y1]), sideOf(lead, [b.x1, b.y1])].filter((s) => s > 0).length
  return left > 0 && left < 4
}

/** One place a label may stand: its point, its words' room, the line there (none at home), and what it costs with no other label about. */
interface Place {
  to: End
  words: Box
  lead?: Lead
  /** the line's extent, and as much round it as keeps lines apart */
  reach?: Box
  own: number
}

/** What the lines of two labels cost them: a line through the other's name; Infinity where the lines would meet. */
function linesClash(a: Place, b: Place, apart: number): number {
  let cost = 0
  if (a.lead !== undefined && a.reach !== undefined) {
    if (b.lead !== undefined && b.reach !== undefined && hit(a.reach, b.reach) && tangled(a.lead, b.lead, apart)) return Infinity
    if (hit(a.reach, b.words) && through(a.lead, b.words)) cost += COST.through
  }
  if (b.lead !== undefined && b.reach !== undefined && hit(b.reach, a.words) && through(b.lead, a.words)) cost += COST.through
  return cost
}

/** The side a label leans to, 1 for right: away from the marks and labels near its spot, the nearest counting most; with none to
 *  either side, away from the middle of the map, where most of the walls are. */
function leanSide(at: { x: number; y: number }, others: readonly { x: number; y: number }[], middle: number): 1 | -1 {
  let push = 0
  for (const { x, y } of others) {
    const [dx, dy] = [at.x - x, at.y - y]
    if (dx !== 0) push += dx / (dx * dx + dy * dy) ** 1.5
  }
  return (push === 0 ? at.x - middle : push) < 0 ? -1 : 1
}

/** What stays where it is: the game's own labels, the symbols, and all the marks to lean away from. */
interface Ground {
  bounds: MapBounds
  unit: number
  /** the window, square, with the whole zone in the middle */
  view: Box
  labels: readonly Box[]
  symbols: readonly Box[]
  near: readonly { x: number; y: number }[]
}

function viewOf(b: MapBounds, unit: number): Box {
  const [x, y, half] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (WINDOW_PX * unit) / 2]
  return { x0: x - half, x1: x + half, y0: y - half, y1: y + half }
}

/** One place of a label, with what it costs beside everything that never moves. `off` is the cost of the line itself; no line at home. */
function placeAt(p: RoomLabel, to: End, { unit, view, labels, symbols }: Ground, off?: number): Place {
  const words = boxOf({ ...p, x: to[0], y: to[1] }, unit)
  let own = 0
  for (const b of labels) own += clash(words, b)
  for (const b of symbols) own += clash(words, b)
  // over its mark a name may pass the window's edge: that alone is no reason to move it
  if (off === undefined) return { to, words, own }
  if (words.x0 < view.x0 || words.x1 > view.x1 || words.y0 < view.y0 || words.y1 > view.y1) own += COST.cut
  const { x, y } = p.at
  const lead: Lead = [[x, y], to]
  const pad = (APART_PX * unit) / 2
  const reach = { x0: Math.min(x, to[0]) - pad, x1: Math.max(x, to[0]) + pad, y0: Math.min(y, to[1]) - pad, y1: Math.max(y, to[1]) + pad }
  for (const b of labels) if (hit(reach, b) && through(lead, b)) own += COST.through
  return { to, words, lead, reach, own: own + off }
}

const homeOf = (p: RoomLabel, ground: Ground): Place => placeAt(p, [p.x, p.y], ground)

/** The places of a label, best first where two cost the same: over its mark, then the nearest row, above before below (where the line would
 *  cross its own words), the smaller lean, the better side. Never past the map's sides. */
function placesOf(p: RoomLabel, ground: Ground): Place[] {
  const { minX, maxX } = ground.bounds
  const row = LABEL_PX[p.size] * LABEL_LIFT * ground.unit
  const side = leanSide(p.at, ground.near, (minX + maxX) / 2)
  const spots = ROWS.flatMap((r) => [-r, r]).flatMap((r) => {
    // from the mark itself: a label over a symbol starts a little above it
    const rise = p.home - p.at.y + r * row
    return LEANS.flatMap((lean, step) => {
      const far = Math.min(Math.abs(rise) / Math.cos(lean), FAR * row)
      const off = (COST.row * far) / row + COST.lean * step
      return [side, -side].map((s) => ({ to: [p.at.x + s * Math.sin(lean) * far, p.at.y + Math.sign(rise) * Math.cos(lean) * far] as const, off, far }))
    })
  })
  return [homeOf(p, ground), ...spots.filter(({ to, far }) => far > 0 && to[0] >= minX && to[0] <= maxX).map(({ to, off }) => placeAt(p, to, ground, off))]
}

/** All the room a label can take, whichever of its places it stands on, its line too. */
function extentOf(p: RoomLabel, unit: number): Box {
  const { x0, x1, y0 } = boxOf({ ...p, ...p.at }, unit)
  const far = (FAR * LABEL_PX[p.size] * LABEL_LIFT + APART_PX) * unit
  return { x0: x0 - far, x1: x1 + far, y0: Math.min(y0 - far, boxOf(p, unit).y0), y1: p.at.y + far }
}

/** For each label, those that can ever be in its way, the nearest first: the soonest to rule a place out. */
function aboutEach(order: readonly RoomLabel[], unit: number): number[][] {
  const wide = order.map((p) => extentOf(p, unit))
  const away = (i: number, j: number): number => Math.hypot(order[i].at.x - order[j].at.x, order[i].at.y - order[j].at.y)
  return wide.map((a, i) => wide.flatMap((b, j) => (j !== i && hit(a, b) ? [j] : [])).sort((j, k) => away(i, j) - away(i, k)))
}

/**
 * Give each label the place that costs least, big ones first and then in the order given, and ask again while any does better elsewhere: a
 * move always lowers the whole map's cost, so it ends, and the same marks give the same places. A label with nothing in its way stays
 * over its mark. Only `x` and `y` change. `fixed` never moves: the game's own labels, and the symbols' boxes.
 */
export function makeRoom(ours: readonly RoomLabel[], fixed: { labels: readonly Words[]; symbols: readonly Box[] }, bounds: MapBounds): void {
  const unit = roomUnit(bounds)
  const ground: Ground = { bounds, unit, view: viewOf(bounds, unit), labels: fixed.labels.map((p) => boxOf(p, unit)), symbols: fixed.symbols, near: [...fixed.labels, ...ours.map((p) => p.at)] }
  const order = [...ours].sort((a, b) => b.size - a.size)
  const about = aboutEach(order, unit)
  // a label that never has to move never needs its other places
  const known: (Place[] | undefined)[] = []
  const now: Place[] = []
  // it leans away from the labels that have moved by then too, so those of one spot fan out
  const placesFor = (i: number): Place[] =>
    (known[i] ??= placesOf(order[i], { ...ground, near: [...ground.near, ...now.flatMap(({ to: [x, y], lead }) => (lead === undefined ? [] : [{ x, y }]))] }))
  /** the place's cost among the others, or no less than `limit` when it reaches that */
  const costOf = (i: number, a: Place, limit: number): number => {
    let cost = a.own
    // the names first: they rule out most places, and lines take longer to compare
    for (const lines of [false, true])
      for (const j of about[i]) {
        if (cost >= limit) return cost
        if (j < now.length) cost += lines ? linesClash(a, now[j], APART_PX * unit) : clash(a.words, now[j].words)
      }
    return cost
  }
  /** the labels with something moved about them since they were last asked */
  const ask = new Set<number>()
  /** Put label `i` where it costs least. */
  const settle = (i: number): void => {
    ask.delete(i)
    const was = now[i]
    let low = costOf(i, was, Infinity)
    if (low === 0) return
    for (const a of placesFor(i)) {
      const cost = costOf(i, a, low)
      // a hair less is a rounding difference, which would never end
      if (cost < low - 1e-9) [now[i], low] = [a, cost]
    }
    if (now[i] !== was) for (const j of about[i]) ask.add(j)
  }
  order.forEach((p, i) => {
    now.push(homeOf(p, ground))
    settle(i)
    // every label before this one has a new neighbour, moved or not
    for (const j of about[i]) if (j < i) ask.add(j)
  })
  for (let round = 0; round < ROUNDS && ask.size > 0; round += 1) for (const i of order.keys()) if (ask.has(i)) settle(i)
  order.forEach((p, i) => {
    ;[p.x, p.y] = now[i].to
  })
}

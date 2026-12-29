// shared/packLabels.ts — WHAT ONE ZONE'S MAP FILES SAY: the labels and the symbol lines of the in-game map pack, worked out
// once for the writer (main/maps/communityPack.ts) and the Cartographer's preview (features/maps/PackPreview.tsx), so the
// picture in the app and the map in game cannot differ. Pure.
//
// A MARK'S TRUE PLACE NEVER MOVES. A label may stand a row or more above or below its spot, and a little to one side, when others are
// in the way; then the spot itself carries a symbol or a small cross, and a thin line leads to the label. With symbols off nothing is drawn
// and nothing moves: every label stands on its spot.

import { inkFor, inkRun, type Ink, type MapLook } from './mapInk'
import { PACK_LAYERS, PACK_STYLES, symbolReach, type MapMarker, type MarkerKind } from './mapMarkers'
import type { MapBounds, MapLayer, MapPoint } from './maps'
import { isZoneLineLabel } from './zoneTravel'

/** A label longer than this is cut. The longest in the packs EQ Legends loads today is 101 characters (2026-12-27). */
export const LABEL_MAX = 80

/**
 * Plain words in a map label's letters, whole: spaces are underscores, and only printable ASCII without a comma gets through. A comma
 * separates the record's fields and a line break ends it, so neither may come from a name.
 */
export function mapWords(words: string): string {
  return words
    .normalize('NFKD')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .replace(/[\s_]+/g, '_')
}

/** Does "Zone lines" switch this label? Only on the game's buttons 1 to 3: the Base button is the game's map as it is. */
export const isSwitchedLine = (label: string, layer: MapLayer): boolean => layer > 0 && isZoneLineLabel(label)

/** Straight lines as a map file has them. */
export interface PackLines {
  /** [x1,y1,z1,x2,y2,z2] x count, flattened */
  coords: number[]
  /** [r,g,b] x count, flattened */
  rgb: number[]
  count: number
}

/** One label of the files: the game's own as it was, or ours. */
export interface PackLabel extends Omit<MapPoint, 'display'> {
  /** what it stands for; none for a label of the game's that is no zone line */
  kinds: readonly MarkerKind[]
  /** ours only: the names on the spot, and the spot itself, which the label may stand beside */
  names?: readonly string[]
  at?: { x: number; y: number }
}

export interface PackDrawing {
  labels: PackLabel[]
  /** the symbols, crosses and leading lines, by layer */
  lines: Record<MapLayer, PackLines>
}

export interface PackDrawOpts {
  /** keep the game's own zone-line labels on buttons 1 to 3; those it has on Base always stay */
  zoneLines: boolean
  /** the map's extent, to size symbols by; undefined draws none */
  bounds: MapBounds | undefined
  /** the map window the colours are for; absent for the light one. The walls are not here: their reader asks mapInk.ts the same. */
  look?: MapLook
}

// ---- marks on one spot ------------------------------------------------------------------------------

/** How many names one spot spells out before "+N". */
const STACK_NAMES = 3

/** The marks by spot: marks on the very same one share a label, or the game draws them over each other. */
function bySpot(markers: readonly MapMarker[]): MapMarker[][] {
  const by = new Map<string, MapMarker[]>()
  for (const m of markers) {
    const key = `${String(Math.round(m.x))},${String(Math.round(m.y))}`
    const here = by.get(key)
    if (here === undefined) by.set(key, [m])
    else here.push(m)
  }
  return [...by.values()]
}

/** The names on one spot as one label: as many whole ones as fit, up to STACK_NAMES, then how many more there are. */
function stackLabel(names: readonly string[]): string {
  const rest = (n: number): string => (names.length > n ? `_+${String(names.length - n)}` : '')
  const words = (n: number): string => mapWords(names.slice(0, n).join(' / '))
  let n = Math.min(STACK_NAMES, names.length)
  while (n > 1 && words(n).length + rest(n).length > LABEL_MAX) n -= 1
  return `${words(n).slice(0, LABEL_MAX - rest(n).length)}${rest(n)}`
}

/** One of our labels with its spot, the kinds whose symbol is drawn there, and the height it stands at when nothing is in the way. */
type Spot = PackLabel & { at: { x: number; y: number }; symbols: readonly MarkerKind[]; home: number }

/** A label over a symbol starts this many reaches above the middle. */
const ABOVE = 1.15

/** Is a symbol of this kind drawn so near already that the two would touch? */
const isShared = (kind: MarkerKind, { x, y }: { x: number; y: number }, reach: number, done: readonly Spot[]): boolean =>
  PACK_STYLES[kind].shares === true && done.some((p) => p.symbols.includes(kind) && Math.hypot(p.at.x - x, p.at.y - y) < 2 * reach)

/** A spot's marks as one label. With symbols (`reach` over 0) it stands just above its own, so neither hides the other. */
function spotLabel(here: readonly MapMarker[], reach: number, done: readonly Spot[]): Spot {
  const { x, y, z, kind } = here[0]
  const kinds = [...new Set(here.flatMap((m) => [m.kind, ...(m.also ?? [])]))]
  const names = [...new Set(here.map((m) => m.label))]
  const { rgb, size, layer } = PACK_STYLES[kind]
  const symbols = kinds.filter((k) => PACK_STYLES[k].shape !== undefined && !isShared(k, here[0], reach, done))
  // A height nobody stated is written 0, as the map packs do.
  const up = symbols.length > 0 ? y - ABOVE * reach : y
  return { layer, x, y: up, home: up, z: z ?? 0, r: rgb[0], g: rgb[1], b: rgb[2], size, label: stackLabel(names), kinds, names, at: { x, y }, symbols }
}

// ---- room between the labels --------------------------------------------------------------------------

/** The map window this many pixels long, the whole zone in it: what the labels are given room for. */
const WINDOW_PX = 640
/** The game's label heights as the app draws them, by size. */
const LABEL_PX = { 1: 10, 2: 12, 3: 14 } as const
const CHAR_W = 0.55
/** Rows a label may stand away from its spot, nearest first; above it before below, where the line to it would cross its words. */
const ROWS = [-1, 1, -2, 2, -3, 3, -4, 4]
/** No line is longer than this many rows, however it leans. */
const FAR = 4
/** How far off straight up a line leans, in degrees: a little, or more where that finds no room. */
const LEANS = [20, 35].map((deg) => (deg * Math.PI) / 180)
/** Two lines closer than this, in the window's pixels, would read as one. */
const APART_PX = 2

interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Where the words stand over a label's point, in label heights: the game sets them centred above a small arrow whose tip is the point
 *  (its map window, 2026-12-27). */
export const LABEL_LIFT = 1.15

/** The room a label's words take, in map units. */
function boxOf(p: Pick<PackLabel, 'x' | 'y' | 'size' | 'label'>, unit: number): Box {
  const px = LABEL_PX[p.size]
  const half = (p.label.length * px * CHAR_W * unit) / 2
  const mid = p.y - LABEL_LIFT * px * unit
  return { x0: p.x - half, x1: p.x + half, y0: mid - px * 0.55 * unit, y1: mid + px * 0.55 * unit }
}

const hit = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

type End = readonly [number, number]
/** The line from a mark to its label. */
type Lead = readonly [End, End]

/** Which side of the line a-b the point c is on: over 0, under 0, or 0 on it. */
const sideOf = ([a, b]: Lead, c: End): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function distTo([a, b]: Lead, c: End): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + t * dx - c[0], a[1] + t * dy - c[1])
}

/** Do two lines cross, or does one end so near the other that they read as one? Two from the same spot may part ways. */
const tangled = (a: Lead, b: Lead, apart: number): boolean =>
  (sideOf(a, b[0]) * sideOf(a, b[1]) < 0 && sideOf(b, a[0]) * sideOf(b, a[1]) < 0) || distTo(a, b[1]) < apart || distTo(b, a[1]) < apart

/** The side a label leans to, 1 for right: away from the marks and labels near its spot, the nearest counting most; with none to
 *  either side, away from the middle of the map, where most of the walls are. */
function leanSide({ at }: Spot, others: readonly { x: number; y: number }[], middle: number): 1 | -1 {
  let push = 0
  for (const { x, y } of others) {
    const [dx, dy] = [at.x - x, at.y - y]
    if (dx !== 0) push += dx / (dx * dx + dy * dy) ** 1.5
  }
  return (push === 0 ? at.x - middle : push) < 0 ? -1 : 1
}

/** The places a label may move to, best first: the nearest row, the smaller lean, then the better side. Never past the map's sides. */
function placesFor({ at, home }: Spot, row: number, side: 1 | -1, { minX, maxX }: MapBounds): End[] {
  return ROWS.flatMap((r) =>
    LEANS.flatMap((lean) =>
      [side, -side].map((s): End => {
        const far = Math.min(Math.abs(r) / Math.cos(lean), FAR) * row
        return [at.x + s * Math.sin(lean) * far, home + Math.sign(r) * Math.cos(lean) * far]
      })
    )
  ).filter(([x]) => x >= minX && x <= maxX)
}

/**
 * Labels that would run into another, or over a symbol, stand a row or more above or below their spot and a little to one side, big ones
 * choosing first and then button 1. A place must be free and its line must meet no other's. The game's own labels never move. One that
 * finds no room within ROWS stays on its spot: a town is told of as crowded instead.
 */
function spread(theirs: readonly PackLabel[], ours: readonly Spot[], bounds: MapBounds, reach: number): void {
  const unit = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / WINDOW_PX
  const taken = theirs.map((p) => boxOf(p, unit))
  const arm = 0.8 * reach
  for (const { at, symbols } of ours) if (symbols.length > 0) taken.push({ x0: at.x - arm, x1: at.x + arm, y0: at.y - arm, y1: at.y + arm })
  const free = (b: Box): boolean => !taken.some((t) => hit(t, b))
  const near = [...theirs, ...ours.map((p) => p.at)]
  const leads: Lead[] = []
  for (const p of [...ours].sort((a, b) => b.size - a.size)) {
    if (!free(boxOf(p, unit))) {
      const from: End = [p.at.x, p.at.y]
      const clear = (to: End): boolean => free(boxOf({ ...p, x: to[0], y: to[1] }, unit)) && !leads.some((l) => tangled(l, [from, to], APART_PX * unit))
      const to = placesFor(p, LABEL_PX[p.size] * 1.15 * unit, leanSide(p, near, (bounds.minX + bounds.maxX) / 2), bounds).find(clear)
      if (to !== undefined) {
        ;[p.x, p.y] = to
        leads.push([from, to])
        near.push(p)
      }
    }
    taken.push(boxOf(p, unit))
  }
}

// ---- lines ----------------------------------------------------------------------------------------------

function addLine(out: PackLines, [a, b]: Lead, z: number, rgb: readonly [number, number, number]): void {
  out.coords.push(a[0], a[1], z, b[0], b[1], z)
  out.rgb.push(...rgb)
  out.count += 1
}

/** One spot's lines: its kinds' symbols, centred on it exactly; and for a label that stands apart, a line to it, from a cross when the spot has no symbol. */
function spotLines(out: PackLines, p: Spot, reach: number): void {
  const { x, y } = p.at
  for (const kind of p.symbols) {
    const { shape = [], rgb } = PACK_STYLES[kind]
    for (const stroke of shape) {
      stroke.slice(1).forEach(([bx, by], i) => {
        const [ax, ay] = stroke[i]
        addLine(out, [[x + ax * reach, y + ay * reach], [x + bx * reach, y + by * reach]], p.z, rgb)
      })
    }
  }
  if (p.y === p.home) return
  const rgb = [p.r, p.g, p.b] as const
  const arm = 0.3 * reach
  if (p.symbols.length === 0) {
    addLine(out, [[x - arm, y], [x + arm, y]], p.z, rgb)
    addLine(out, [[x, y - arm], [x, y + arm]], p.z, rgb)
  }
  // from the symbol's edge, not across it; to the label's point, the one part of it that keeps its place at every zoom
  const far = Math.hypot(p.x - x, p.y - y)
  const skip = p.symbols.length > 0 ? Math.min(reach / far, 1) : 0
  addLine(out, [[x + skip * (p.x - x), y + skip * (p.y - y)], [p.x, p.y]], p.z, rgb)
}

/** A label in the colour the look asks for. */
function inked<T extends PackLabel>(p: T, look: MapLook): T {
  const [r, g, b]: Ink = inkFor([p.r, p.g, p.b], look)
  return { ...p, r, g, b }
}

const noLines = (): PackLines => ({ coords: [], rgb: [], count: 0 })

/** How far apart the marks with a symbol stand: the middle one of their distances to the nearest other mark. Two of a kind that shares a
 *  symbol do not count, and one mark alone stands far from everything. */
function symbolGap(markers: readonly MapMarker[]): number {
  const near = markers.flatMap((m) => {
    const { shape, shares } = PACK_STYLES[m.kind]
    if (shape === undefined) return []
    const others = markers.filter((o) => (o.x !== m.x || o.y !== m.y) && !(shares === true && o.kind === m.kind))
    return [Math.min(...others.map((o) => Math.hypot(o.x - m.x, o.y - m.y)))]
  })
  return near.length === 0 ? Infinity : near.sort((a, b) => a - b)[Math.floor((near.length - 1) / 2)]
}

/** One zone as the pack writes it: the game's own labels (`theirs`), its zone lines only when wanted, and our marks. */
export function packDrawing(theirs: readonly Omit<MapPoint, 'display'>[], markers: readonly MapMarker[], { zoneLines, bounds, look = 'light' }: PackDrawOpts): PackDrawing {
  const reach = bounds === undefined ? 0 : symbolReach(bounds, symbolGap(markers))
  const own = theirs.flatMap((p): PackLabel[] => {
    const line = isZoneLineLabel(p.label)
    return !zoneLines && line && p.layer > 0 ? [] : [{ ...p, kinds: line ? ['zoneline'] : [] }]
  })
  const ours: Spot[] = []
  for (const layer of PACK_LAYERS) for (const here of bySpot(markers.filter((m) => PACK_STYLES[m.kind].layer === layer))) ours.push(spotLabel(here, reach, ours))
  const lines: PackDrawing['lines'] = { 0: noLines(), 1: noLines(), 2: noLines(), 3: noLines() }
  if (bounds !== undefined) {
    spread(own, ours, bounds, reach)
    for (const p of ours) spotLines(lines[p.layer], p, reach)
  }
  for (const layer of PACK_LAYERS) lines[layer].rgb = inkRun(lines[layer].rgb, look)
  return { labels: [...own, ...ours].map((p) => inked(p, look)), lines }
}

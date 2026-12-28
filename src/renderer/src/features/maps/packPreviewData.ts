// maps/packPreviewData.ts — what the Cartographer's preview draws: the game's own map of a zone, which the pack is written
// over, and the pack's drawing (shared/packLabels.ts) in the shape the map canvas takes. Pure, node-tested.
//
// ONLY THE DEFAULT MAP'S LAYERS: a zone's map in the app can take layers from another author's set (MapData.sources says which), and
// the pack never holds those.

import type { MapBounds, MapData, MapLines, MapPoint } from '@shared/maps'
import { inkRun, type MapLook } from '../../../../shared/mapInk'
import { onMap } from '../../../../shared/mapLoc'
import type { MapMarker, MarkerKind, PackLayer, PackZone } from '../../../../shared/mapMarkers'
import { isSwitchedLine, type PackDrawing, type PackLabel } from '../../../../shared/packLabels'
import type { LayerMask } from './mapGeometry'

/** The game draws its map on tan or on near-black, by UI skin. The dark one is as measured (mapInk.ts DARK_GROUND). */
export const MAP_GROUND: Readonly<Record<MapLook, string>> = { light: '#b7ab91', dark: '#101010' }
/** Black stays black, as in the game. Each set is drawn on its own ground only: a second Light / Dark choice, for the ground alone, showed the
 *  light set's black walls on near-black and read as a broken dark set (owner, 2026-12-28). */
export const MAP_INK = '#000000'

/** The game's own walls in the colours the set for this look writes. */
export const wallsFor = (lines: MapLines, look: MapLook): MapLines => (look === 'light' ? lines : { ...lines, palette: Uint8Array.from(inkRun([...lines.palette], look)) })

export const DEFAULT_ONLY = { geometry: 'default', labels: 'default' } as const

export interface DefaultMap {
  zone: string
  lines: MapLines
  points: MapPoint[]
  /** which of the four files are the game's own */
  layers: LayerMask
  bounds: MapBounds
}

const LAYERS = [0, 1, 2, 3] as const

/** The extent the writer sizes symbols by: the default map's lines and labels but for layer 2's (main/maps/parseMap.ts computeBounds). */
function boundsOf(lines: MapLines, points: readonly MapPoint[], layers: LayerMask): MapBounds {
  const b: MapBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity }
  const grow = (x: number, y: number, z: number): void => {
    b.minX = Math.min(b.minX, x)
    b.maxX = Math.max(b.maxX, x)
    b.minY = Math.min(b.minY, y)
    b.maxY = Math.max(b.maxY, y)
    b.minZ = Math.min(b.minZ, z)
    b.maxZ = Math.max(b.maxZ, z)
  }
  const { coords: c } = lines
  for (let i = 0; i < lines.count; i += 1) {
    if (lines.layer[i] === 2 || !layers[lines.layer[i]]) continue
    for (const o of [i * 6, i * 6 + 3]) grow(c[o], c[o + 1], c[o + 2])
  }
  for (const p of points) if (p.layer !== 2) grow(p.x, p.y, p.z)
  return b
}

/** The game's own map in a loaded zone; null when it has none, and then the pack has none either. */
export function defaultMapOf(data: MapData): DefaultMap | null {
  const own = new Set<number>()
  for (const s of data.sources) if (s.packId === 'default') own.add(s.layer)
  if (own.size === 0) return null
  const layers = LAYERS.map((l) => own.has(l))
  const points: MapPoint[] = []
  for (const p of data.points) if (layers[p.layer]) points.push(p)
  const all = own.size === data.sources.length
  const bounds = all ? data.bounds : boundsOf(data.lines, points, layers)
  return Number.isFinite(bounds.minX) ? { zone: data.zone, lines: data.lines, points, layers, bounds } : null
}

/** The marks inside the zone's drawing, the ones the writer writes. */
export function marksOnMap(markers: readonly MapMarker[], bounds: MapBounds): MapMarker[] {
  const out: MapMarker[] = []
  for (const m of markers) if (onMap(m, bounds)) out.push(m)
  return out
}

/** How many of the game's own labels are zone lines the switch takes off. */
export function zoneLinesOf(points: readonly MapPoint[]): number {
  let n = 0
  for (const p of points) if (isSwitchedLine(p.label, p.layer)) n += 1
  return n
}

/** The spots of a kind. */
export function labelsOf(labels: readonly PackLabel[], kind: MarkerKind): PackLabel[] {
  const out: PackLabel[] = []
  for (const l of labels) if (l.kinds.includes(kind)) out.push(l)
  return out
}

/** How many of our labels each of the game's buttons has. */
export function marksByLayer(labels: readonly PackLabel[]): Record<PackLayer, number> {
  const out = { 1: 0, 2: 0, 3: 0 }
  for (const { layer, at } of labels) if (layer !== 0 && at !== undefined) out[layer] += 1
  return out
}

/** The pack's symbol lines as the map canvas takes them. */
export function drawnLines(lines: PackDrawing['lines']): MapLines {
  const count = LAYERS.reduce<number>((n, l) => n + lines[l].count, 0)
  const out: MapLines = { coords: new Float32Array(count * 6), palette: new Uint8Array(0), colorIndex: new Uint8Array(count), layer: new Uint8Array(count), count }
  const colours = new Map<string, number>()
  const palette: number[] = []
  let at = 0
  for (const l of LAYERS) {
    const { coords, rgb } = lines[l]
    out.coords.set(coords, at * 6)
    for (let i = 0; i < lines[l].count; i += 1, at += 1) {
      const c = rgb.slice(i * 3, i * 3 + 3)
      const known = colours.get(c.join())
      if (known === undefined) {
        colours.set(c.join(), colours.size)
        palette.push(...c)
      }
      out.colorIndex[at] = known ?? colours.size - 1
      out.layer[at] = l
    }
  }
  return { ...out, palette: Uint8Array.from(palette) }
}

/** The zone with the most of the marks, among those the preview can show; null when none has any. */
export function busiestZone(marks: readonly PackZone[], shown: readonly string[]): { zone: string; marks: number } | null {
  let best: { zone: string; marks: number } | null = null
  for (const { zone, markers } of marks) if (markers.length > (best?.marks ?? 0) && shown.includes(zone)) best = { zone, marks: markers.length }
  return best
}

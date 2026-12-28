// maps/PackMap.tsx — the Cartographer's preview surface: the game's own walls, the pack's symbols and its labels, drawn as the
// files will say them (shared/packLabels.ts). The canvas, the zoom and the label rule are the Zone map's own (MapCanvas,
// useMapViewport, labelLayout). It is the app's drawing, never a picture of the game's window.

import { useMemo, useRef, type JSX, type KeyboardEvent, type RefObject } from 'react'
import { Box } from '@mui/material'
import type { MapLook } from '@shared/mapInk'
import type { MarkerKind } from '@shared/mapMarkers'
import type { PackDrawing, PackLabel } from '@shared/packLabels'
import { LABEL_LIFT } from '@shared/packRoom'
import { LABEL_FONT_PX, layoutLabels, type LabelItem } from './labelLayout'
import { MapCanvas } from './MapCanvas'
import { ZOOM_STEP, type LayerMask } from './mapGeometry'
import { MAP_GROUND, MAP_INK, drawnLines, labelsOf, wallsFor, type DefaultMap } from './packPreviewData'
import type { MapViewport } from './useMapViewport'

const CHAR_W = 0.55

export interface PackMapProps {
  map: DefaultMap
  drawing: PackDrawing
  vp: MapViewport
  hostRef: RefObject<HTMLDivElement | null>
  /** the four buttons of the game's map window */
  layers: LayerMask
  /** the set drawn; `drawing` is in its colours already, the walls are not */
  look: MapLook
  /** the map window it is drawn on, which the player may turn */
  ground: MapLook
  /** every name, as the game prints them, or only those that fit */
  all: boolean
  /** ring this kind's marks */
  lit: MarkerKind | null
  /** the mark being read: its place among `drawing.labels` */
  read: number | null
  onRead: (index: number | null) => void
}

interface Placed {
  index: number
  label: PackLabel
  px: number
  py: number
  shown: boolean
}

/** The labels in view, the words centred above their point as the game sets them, each told whether its words are drawn. */
export function placeLabels(labels: readonly PackLabel[], vp: Pick<MapViewport, 'toScreen' | 'size'>, layers: LayerMask, all: boolean): Placed[] {
  const items: LabelItem[] = []
  labels.forEach((label, index) => {
    if (!layers[label.layer]) return
    const { px, py } = vp.toScreen(label.x, label.y)
    const display = label.label.replace(/_/g, ' ')
    const half = (display.length * LABEL_FONT_PX[label.size] * CHAR_W) / 2
    if (px + half < 0 || px - half > vp.size.w || py < 0 || py > vp.size.h + 30) return
    items.push({ index, point: { ...label, display }, px, py: py - LABEL_LIFT * LABEL_FONT_PX[label.size], inBand: true })
  })
  return layoutLabels(items).map((s) => ({ index: s.index, label: labels[s.index], px: s.px, py: s.py + LABEL_LIFT * LABEL_FONT_PX[s.point.size], shown: all || s.shown }))
}

const inkOf = ({ r, g, b }: PackLabel): string => `rgb(${String(r)},${String(g)},${String(b)})`

function MarkLabel({ p, ground, dim, bold, onRead }: { p: Placed; ground: MapLook; dim: boolean; bold: boolean; onRead: (index: number) => void }): JSX.Element {
  const ink = inkOf(p.label)
  const px = LABEL_FONT_PX[p.label.size]
  return (
    <Box
      data-testid="maps-pack-label"
      data-kind={p.label.kinds[0]}
      onClick={(e) => {
        e.stopPropagation()
        onRead(p.index)
      }}
      sx={{ position: 'absolute', left: p.px, top: p.py, transform: 'translate(-50%, -100%)', minWidth: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: dim ? 0.18 : 1, zIndex: bold ? 3 : dim ? 0 : 1, cursor: 'pointer', color: ink, whiteSpace: 'nowrap' }}
    >
      {(p.shown || bold) && (
        <Box component="span" sx={{ fontSize: px, lineHeight: 1.25, fontWeight: bold ? 700 : 400, textShadow: `0 0 2px ${MAP_GROUND[ground]}, 0 0 2px ${MAP_GROUND[ground]}, 0 0 3px ${MAP_GROUND[ground]}` }}>
          {p.label.label.replace(/_/g, ' ')}
        </Box>
      )}
      {/* the game's own small arrow, its tip on the point */}
      <Box component="span" sx={{ width: 5, height: LABEL_LIFT * px - px * 0.625, flexShrink: 0, background: `linear-gradient(${ink},${ink}) center top/1px 100% no-repeat, linear-gradient(${ink},${ink}) center calc(100% - 1px)/3px 1px no-repeat` }} />
    </Box>
  )
}

/** A ring round every spot of the kind pointed at. */
function Rings({ labels, lit, vp, ground }: { labels: readonly PackLabel[]; lit: MarkerKind; vp: MapViewport; ground: MapLook }): JSX.Element {
  const here = labelsOf(labels, lit)
  const r = here.length > 25 ? 6 : 10
  return (
    <>
      {here.map((l) => {
        const { px, py } = vp.toScreen(l.at?.x ?? l.x, l.at?.y ?? l.y)
        return <Box key={`${String(l.x)},${String(l.y)},${l.label}`} data-testid="maps-pack-ring" sx={{ position: 'absolute', left: px - r, top: py - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: '2px solid', borderColor: ground === 'dark' ? '#ffd98a' : '#5a2c00', pointerEvents: 'none', zIndex: 2 }} />
      })}
    </>
  )
}

/** Arrow keys move the view, + and - zoom, 0 shows the whole zone. */
function useKeys(vp: MapViewport): (e: KeyboardEvent) => void {
  return (e) => {
    const step = 60 / vp.view.scale
    const by: Partial<Record<string, readonly [number, number]>> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = by[e.key]
    if (move !== undefined) vp.centerOn(vp.view.cx + move[0], vp.view.cy + move[1])
    else if (e.key === '+' || e.key === '=') vp.zoomBy(ZOOM_STEP)
    else if (e.key === '-') vp.zoomBy(1 / ZOOM_STEP)
    else if (e.key === '0') vp.fit()
    else return
    e.preventDefault()
  }
}

export function PackMap({ map, drawing, vp, hostRef, layers, look, ground, all, lit, read, onRead }: PackMapProps): JSX.Element {
  const symbols = useMemo(() => drawnLines(drawing.lines), [drawing])
  const placed = useMemo(() => placeLabels(drawing.labels, vp, layers, all), [drawing, vp, layers, all])
  const lines = useMemo(() => wallsFor(map.lines, look), [map, look])
  const walls = useMemo<LayerMask>(() => map.layers.map((own, l) => own && layers[l]), [map, layers])
  const onKeyDown = useKeys(vp)
  const down = useRef<number>(0)
  return (
    <Box
      ref={hostRef}
      tabIndex={0}
      role="group"
      aria-label="Map preview. Arrow keys move it, plus and minus zoom."
      data-testid="maps-pack-map"
      data-zone={map.zone}
      data-look={look}
      data-ground={ground}
      data-labels={drawing.labels.length}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        down.current = e.clientX + e.clientY
        vp.onPointerDown(e)
      }}
      onPointerMove={vp.onPointerMove}
      onPointerUp={vp.onPointerUp}
      onPointerCancel={vp.onPointerCancel}
      onLostPointerCapture={vp.onPointerCancel}
      onClick={(e) => {
        if (Math.abs(e.clientX + e.clientY - down.current) < 4) onRead(null)
      }}
      sx={{ position: 'absolute', inset: 0, overflow: 'hidden', touchAction: 'none', cursor: vp.dragging ? 'grabbing' : 'grab', userSelect: 'none', bgcolor: MAP_GROUND[ground], '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: -2 } }}
    >
      <Box sx={{ position: 'absolute', inset: 0, opacity: lit === null ? 1 : 0.45 }}>
        <MapCanvas lines={lines} vp={vp} layers={walls} ink={MAP_INK} />
        <MapCanvas lines={symbols} vp={vp} layers={layers} ink={MAP_INK} />
      </Box>
      {placed.map((p) => (
        <MarkLabel key={p.index} p={p} ground={ground} dim={lit !== null && !p.label.kinds.includes(lit)} bold={read === p.index} onRead={onRead} />
      ))}
      {lit !== null && <Rings labels={drawing.labels} lit={lit} vp={vp} ground={ground} />}
    </Box>
  )
}

// maps/PackPreview.tsx — the Cartographer's live preview: one zone as the in-game maps will show it, under the switches as they
// are now (owner, 2026-12-27: "needs a mini zone preview on the page"). What it draws is the pack's own drawing
// (shared/packLabels.ts) over the game's own map; its controls change only the preview, never the choices, but for
// "Turn off ..." on a crowded button.

import { useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react'
import { Box, Button, IconButton, Link, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import RemoveIcon from '@mui/icons-material/Remove'
import type { MapLook } from '@shared/mapInk'
import { MARKER_KINDS, PACK_LAYER_WORDS, PACK_LAYERS, PACK_STYLES, type MarkerKind, type PackCounts, type PackLayer } from '@shared/mapMarkers'
import type { MapBounds, ZoneShort } from '@shared/maps'
import { hiddenZoneStems } from '../../../../shared/clientZones'
import { packDrawing, type PackDrawing } from '../../../../shared/packLabels'
import { TOWNS, kindsAt, levelToQuiet, type PackLevel } from '../../../../shared/packLevels'
import { TOGGLE_SX, ViewToggle } from '../../components/ViewToggle'
import ZoneSelect from './MapZoneSelect'
import { ZOOM_STEP } from './mapGeometry'
import { PackMap } from './PackMap'
import { turnOffPackKind, usePackLook, type PackMix } from './packChoices'
import { CROWDED, packMarkers, type PackAsk, type PackMarkers, type PackSources } from './packMarkers'
import { DEFAULT_ONLY, busiestZone, defaultMapOf, marksByLayer, marksOnMap, zoneLinesOf, type DefaultMap } from './packPreviewData'
import { useMapData, useMapPacks, useOfferedZones } from './useMapData'
import { useMapViewport } from './useMapViewport'
import { loadZoneSelection } from './zoneFollow'
import { zoneLabel } from './zoneOptions'

const FIRST_ZONE = 'qeynos'
const NO_ZONES: ReadonlySet<ZoneShort> = new Set()

export interface PreviewZone {
  zone: ZoneShort | null
  pick: (zone: ZoneShort) => void
  zones: readonly ZoneShort[]
  /** the game's own map of it; null while it loads, or when there is none */
  map: DefaultMap | null
  loading: boolean
  /** the kinds on in this zone: its own choices, Towns' or those of all zones */
  kinds: readonly MarkerKind[]
  /** each kind's places in this zone; null until known */
  here: PackCounts | null
  /** the pack's drawing for the switches, and with one more kind on (the one pointed at) */
  drawing: PackDrawing | null
  withLit: PackDrawing | null
}

/** One zone's marks for some kinds, as the writer would draw them. */
function drawZone(sources: PackSources, map: DefaultMap, { kinds, symbols, look }: { kinds: readonly MarkerKind[]; symbols: boolean; look: MapLook }, ask: PackAsk): PackDrawing {
  const marks = packMarkers({ ...sources, zones: sources.zones.filter((z) => z.zone === map.zone) }, kinds, ask).zones[0]?.markers ?? []
  return packDrawing(map.points, marksOnMap(marks, map.bounds), { zoneLines: kinds.includes('zoneline'), bounds: symbols ? map.bounds : undefined, look })
}

/** The zone on the preview, starting at the Zone map's. */
export function usePreviewZone(sources: PackSources | null, choices: PackMix, ask: PackAsk, lit: MarkerKind | null): PreviewZone {
  const { zones: all, clientZones } = useMapPacks()
  const offered = useOfferedZones(all, null)
  const zones = useMemo(() => {
    const hidden = new Set(hiddenZoneStems(offered, clientZones, []))
    return offered.filter((z) => !hidden.has(z))
  }, [offered, clientZones])
  const [picked, pick] = useState<ZoneShort | null>(() => loadZoneSelection().zone)
  const zone = picked ?? (zones.includes(FIRST_ZONE) ? FIRST_ZONE : (zones[0] ?? null))
  const { data, loading } = useMapData(zone, DEFAULT_ONLY)
  const map = useMemo(() => (data?.zone !== zone ? null : defaultMapOf(data)), [data, zone])
  const { symbols } = choices
  const look = usePackLook()
  const kinds = useMemo(() => (zone === null ? choices.kinds : kindsAt(choices, zone)), [choices, zone])
  const here = useMemo(() => {
    if (sources === null || zone === null) return null
    const { counts } = packMarkers({ ...sources, zones: sources.zones.filter((z) => z.zone === zone) }, kinds, ask)
    return { ...counts, zoneline: map === null ? 0 : zoneLinesOf(map.points) }
  }, [sources, zone, kinds, ask, map])
  const drawing = useMemo(() => (sources === null || map === null ? null : drawZone(sources, map, { kinds, symbols, look }, ask)), [sources, map, kinds, symbols, look, ask])
  const extra = lit !== null && !kinds.includes(lit) ? lit : null
  const withLit = useMemo(
    () => (extra === null || sources === null || map === null ? drawing : drawZone(sources, map, { kinds: [...kinds, extra], symbols, look }, ask)),
    [extra, sources, map, kinds, symbols, look, ask, drawing]
  )
  return { zone, pick, zones, map, loading, kinds, here, drawing, withLit }
}

interface Crowd {
  layer: PackLayer
  marks: number
  /** the kind with the most places on that button */
  kind: MarkerKind | undefined
}

/** The fullest in-game button in this zone, when it is over the crowded mark. */
function crowdOf(drawing: PackDrawing, kinds: readonly MarkerKind[], here: PackCounts): Crowd | null {
  const by = marksByLayer(drawing.labels)
  const layer = PACK_LAYERS.reduce((a, b) => (by[b] > by[a] ? b : a))
  const marks = by[layer]
  if (marks <= CROWDED) return null
  const [kind] = MARKER_KINDS.filter((k) => PACK_STYLES[k].layer === layer && k !== 'zoneline' && kinds.includes(k)).sort((a, b) => here[b] - here[a])
  return { layer, marks, kind }
}

const ourMarks = (labels: PackDrawing['labels']): number => PACK_LAYERS.reduce((n, l) => n + marksByLayer(labels)[l], 0)

/** Nothing of the player's in this zone ("Only bankers" in a dungeon): where most of them are, one press away. */
function Elsewhere({ preview, marks }: { preview: PreviewZone; marks: PackMarkers | null }): JSX.Element {
  const best = marks === null ? null : busiestZone(marks.zones, preview.zones)
  return (
    <Typography variant="body2" component="div" data-testid="maps-pack-elsewhere" sx={{ px: 1, py: 0.5, color: 'text.secondary' }}>
      None of these marks are in this zone.{' '}
      {best !== null && (
        <Link component="button" variant="body2" onClick={() => preview.pick(best.zone)} sx={{ verticalAlign: 'baseline' }}>
          Show {zoneLabel(best.zone)} ({best.marks})
        </Link>
      )}
    </Typography>
  )
}

/** Off for this zone, or for every town when it is one: never for all zones. */
function QuietButton({ zone, kind, places, choices, level: editing }: { zone: string; kind: MarkerKind; places: number; choices: PackMix; level: PackLevel }): JSX.Element {
  const level = levelToQuiet(choices, { zone, editing, kind })
  return (
    <Button size="small" variant="outlined" onClick={() => turnOffPackKind(level, kind)} data-testid="maps-pack-crowd-off" data-level={level} sx={{ py: 0 }}>
      Turn off {PACK_STYLES[kind].name} in {level === TOWNS ? `all towns (${String(places)} here)` : `${zoneLabel(zone)} (${String(places)})`}
    </Button>
  )
}

/** The strip under the map: is a button crowded, and the one press that helps most. */
function CrowdStrip({ preview, choices, level, marks }: Pick<PackPreviewProps, 'preview' | 'choices' | 'level' | 'marks'>): JSX.Element | null {
  const { drawing, here, zone } = preview
  if (drawing === null || here === null || zone === null) return null
  const crowd = crowdOf(drawing, preview.kinds, here)
  const n = drawing.labels.length
  if (ourMarks(drawing.labels) === 0) return <Elsewhere preview={preview} marks={marks} />
  if (crowd === null) {
    return (
      <Typography variant="body2" data-testid="maps-pack-crowd" data-crowded="false" sx={{ px: 1, py: 0.5, color: 'text.secondary' }}>
        Not crowded: {n.toLocaleString()} {n === 1 ? 'label' : 'labels'} in this zone.
      </Typography>
    )
  }
  const { kind } = crowd
  return (
    <Stack direction="row" useFlexGap spacing={1} data-testid="maps-pack-crowd" data-crowded="true" sx={{ px: 1, py: 0.5, alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="body2" sx={{ color: 'warning.main', fontWeight: 600 }}>
        Crowded: {crowd.marks} marks on button {crowd.layer}
      </Typography>
      {kind !== undefined && <QuietButton zone={zone} kind={kind} places={here[kind]} choices={choices} level={level} />}
    </Stack>
  )
}

const LAYER_VALUES = [0, 1, 2, 3] as const
const ALL_LAYERS = [true, true, true, true] as const

/** What the line under the map says: the mark being read, the kind pointed at, or what "Tidy" leaves out. */
function readOut({ drawing, here }: PreviewZone, lit: MarkerKind | null, read: number | null, on: boolean): ReactNode {
  const label = read === null ? undefined : drawing?.labels[read]
  if (label !== undefined) {
    const kinds = label.kinds.map((k) => PACK_STYLES[k].name).join(', ')
    return `${(label.names ?? [label.label.replace(/_/g, ' ')]).join(', ')}. ${label.kinds.length === 0 ? "The game's own label." : `${kinds}, button ${String(label.layer)}.`}`
  }
  if (lit !== null && here !== null) {
    const n = here[lit]
    const { name } = PACK_STYLES[lit]
    if (n === 0) return `${name}: none in this zone.`
    const spots = `${String(n)} ${n === 1 ? 'place' : 'places'}`
    return on ? `${name}: ${spots} in this zone, ringed on the map.` : `${name} would add ${spots} here, ringed on the map.`
  }
  return 'Press a mark to read it. Drag to move, wheel to zoom.'
}

export interface PackPreviewProps {
  preview: PreviewZone
  choices: PackMix
  /** whose switches are on the page */
  level: PackLevel
  lit: MarkerKind | null
  /** every zone's marks; null until known */
  marks: PackMarkers | null
}

function ZonePick({ preview }: { preview: PreviewZone }): JSX.Element {
  return <ZoneSelect zones={preview.zones} zone={preview.zone} onPick={preview.pick} hidden={NO_ZONES} showAll onShowAll={() => undefined} />
}

const ZOOM_SX = { width: 32, height: 32, border: 1, borderColor: 'divider', borderRadius: 1 } as const
/** Its own height, so the page never jumps while a zone loads. */
const FRAME_SX = { position: 'relative', border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden', height: 'min(38vh, 380px)', '@container pack (min-width: 900px)': { height: 'clamp(320px, calc(100vh - 400px), 640px)' } } as const
/** On a narrow window the map stays on top while the choices scroll under it. */
const STICK_SX = { position: 'sticky', top: 0, zIndex: 4, bgcolor: 'background.default', pt: 1, pb: 0.5, order: 1, '@container pack (min-width: 900px)': { position: 'static' } } as const

/** No map to draw: why. */
function NoMap({ preview }: { preview: PreviewZone }): JSX.Element {
  const { loading, zone } = preview
  return (
    <Box sx={STICK_SX}>
      <ZonePick preview={preview} />
      <Box sx={{ ...FRAME_SX, mt: 1, display: 'grid', placeItems: 'center', p: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }} data-testid="maps-pack-no-map">
          {loading || zone === null ? 'Loading the map…' : 'The game has no map of its own for this zone, so none is made.'}
        </Typography>
      </Box>
    </Box>
  )
}

/** Names run right of their spots: the whole-zone view leaves them some room there. */
const withNameRoom = (b: MapBounds): MapBounds => ({ ...b, maxX: b.maxX + 0.14 * (b.maxX - b.minX) })

function Drawn({ map, preview, choices, level, lit, marks }: PackPreviewProps & { map: DefaultMap }): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const vp = useMapViewport({ bounds: useMemo(() => withNameRoom(map.bounds), [map]), id: map.zone, hostRef })
  const [layers, setLayers] = useState<readonly boolean[]>(ALL_LAYERS)
  const [all, setAll] = useState(false)
  // the set's own map window, until the player turns it to see the set on the other
  const look = usePackLook()
  const [ground, setGround] = useState<MapLook>(look)
  useEffect(() => setGround(look), [look])
  const [read, setRead] = useState<number | null>(null)
  const drawing = preview.withLit
  useEffect(() => setRead(null), [drawing])
  return (
    <>
      <Box sx={STICK_SX}>
        <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', mb: 1, flexWrap: 'wrap' }}>
          <ZonePick preview={preview} />
          <IconButton size="small" aria-label="Zoom in" onClick={() => vp.zoomBy(ZOOM_STEP)} data-testid="maps-pack-zoom-in" sx={ZOOM_SX}>
            <AddIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" aria-label="Zoom out" disabled={!vp.zoomedIn} onClick={() => vp.zoomBy(1 / ZOOM_STEP)} sx={ZOOM_SX}>
            <RemoveIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" aria-label="Show the whole zone" disabled={!vp.zoomedIn} onClick={vp.fit} sx={ZOOM_SX}>
            <FitScreenIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={FRAME_SX}>{drawing !== null && <PackMap map={map} drawing={drawing} vp={vp} hostRef={hostRef} layers={layers} look={look} ground={ground} all={all} lit={lit} read={read} onRead={setRead} />}</Box>
        <CrowdStrip preview={preview} choices={choices} level={level} marks={marks} />
      </Box>
      <Box sx={{ order: 2, display: 'grid', gap: 1 }}>
        <Typography variant="body2" aria-live="polite" data-testid="maps-pack-read" sx={{ px: 1, minHeight: 20 }}>
          {readOut({ ...preview, drawing }, lit, read, lit !== null && preview.kinds.includes(lit))}
        </Typography>
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center', px: 1 }}>
          <ToggleButtonGroup
            size="small"
            aria-label="Buttons of the game's map window"
            value={LAYER_VALUES.filter((l) => layers[l])}
            onChange={(_e, v: number[]) => setLayers(LAYER_VALUES.map((l) => v.includes(l)))}
          >
            {LAYER_VALUES.map((l) => (
              <ToggleButton key={l} value={l} data-testid={`maps-pack-layer-${String(l)}`} sx={TOGGLE_SX} title={l === 0 ? "The game's own map, on or off in this preview" : `Button ${String(l)} of the game's map window, in this preview`}>
                {l === 0 ? 'Base' : `${String(l)} ${PACK_LAYER_WORDS[l]}`}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <ViewToggle
            label="Names"
            value={all ? 'all' : 'tidy'}
            onChange={(v) => setAll(v === 'all')}
            testId="maps-pack-names"
            options={[
              { value: 'tidy', label: 'Tidy names', title: 'Only the names that fit; zoom in to see more' },
              { value: 'all', label: 'All, as in game', title: 'Every name, also where they overlap, as the game prints them' }
            ]}
          />
          <ViewToggle
            label="Ground"
            value={ground}
            onChange={setGround}
            testId="maps-pack-ground"
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' }
            ]}
          />
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary', px: 1 }}>
          These change only the preview. It is the app&apos;s own drawing of the map files, not a picture of the game: text size and ground differ with your game skin.
        </Typography>
      </Box>
    </>
  )
}

export function PackPreview(props: PackPreviewProps): JSX.Element {
  const { map } = props.preview
  return map === null ? <NoMap preview={props.preview} /> : <Drawn key={map.zone} {...props} map={map} />
}

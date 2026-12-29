// maps/MapPortMarks.tsx — where the druid, wizard and item ports land on the zone's map (2026-12-27, with the in-game map
// pack, so the two show the same marks: shared/mapMarkers.ts `portLandings`). Drawn like the succor mark; its hover names
// the ports. A landing the map does not draw is left out.

import { useEffect, useMemo, useState, type JSX } from 'react'
import type { MapBounds, ZoneShort } from '@shared/maps'
import { portLandings, type PortLanding } from '@shared/mapMarkers'
import type { ZonePort } from '@shared/zoneTravel'
import { MapSuccorMark, MarkGlyph, PlaceMark } from './MapSuccorMark'
import type { MapViewport } from './useMapViewport'
import { watchZonePorts } from './zonePortsPull'

/** The mark's colour: a blue apart from the succor point's cyan. */
export const PORT_COLOR = '#8c9eff'
const GLYPH_PX = 14

export const PortGlyph = (): JSX.Element => <MarkGlyph letter="P" color={PORT_COLOR} size={GLYPH_PX} />

/** The port landings on this zone's map. */
export function usePortsOnMap(zone: ZoneShort, bounds: MapBounds): readonly PortLanding[] {
  const [ports, setPorts] = useState<readonly ZonePort[]>([])
  useEffect(() => watchZonePorts(setPorts), [])
  return useMemo(() => portLandings(ports, zone, bounds), [ports, zone, bounds])
}

const portsTitle = ({ ports }: PortLanding): string => `Lands here: ${[...new Set(ports.map((p) => p.item ?? p.gameName ?? p.spell))].join(', ')}`

interface MarksProps {
  zone: ZoneShort
  bounds: MapBounds
  vp: MapViewport
}

/** Every place magic puts you in this zone: its succor point and its port landings. */
export function MapArrivalMarks(props: MarksProps): JSX.Element {
  return (
    <>
      <MapSuccorMark {...props} />
      <MapPortMarks {...props} />
    </>
  )
}

function MapPortMarks({ zone, bounds, vp }: MarksProps): JSX.Element {
  const landings = usePortsOnMap(zone, bounds)
  return (
    <>
      {landings.map((l) => {
        const { x, y, label } = l.marker
        return <PlaceMark key={`${String(x)},${String(y)}`} testId="maps-port" at={vp.toScreen(x, y)} title={portsTitle(l)} glyph={<PortGlyph />} color={PORT_COLOR} word={label} />
      })}
    </>
  )
}

// maps/PackSwatch.tsx — a kind of mark as the in-game map draws it, on a scrap of the map's ground, light or dark as the set is: the legend of the
// Cartographer's switches. Drawn from the one table of kinds (shared/mapMarkers.ts), so it cannot differ from the maps.

import type { JSX } from 'react'
import { inkFor } from '@shared/mapInk'
import { PACK_STYLES, type MarkerKind } from '@shared/mapMarkers'
import { usePackLook } from './packChoices'
import { MAP_GROUND } from './packPreviewData'

const W = 40
const H = 28

export function PackSwatch({ kind, off }: { kind: MarkerKind; off: boolean }): JSX.Element {
  const look = usePackLook()
  const { rgb, shape, size } = PACK_STYLES[kind]
  const ink = `rgb(${inkFor(rgb, look).join(',')})`
  const px = [0, 10, 12, 14][size]
  const plus = (x: number): JSX.Element => <path d={`M${String(x)} 14h7M${String(x + 3.5)} 10.5v7`} stroke={ink} strokeWidth={1.5} />
  return (
    <svg width={W} height={H} viewBox={`0 0 ${String(W)} ${String(H)}`} aria-hidden style={{ background: MAP_GROUND[look], borderRadius: 4, flexShrink: 0, ...(off && { filter: 'grayscale(1)', opacity: 0.5 }) }}>
      {shape === undefined ? (
        <>
          {plus(3)}
          <text x={12} y={14 + px * 0.36} fontSize={px} fontWeight={600} fill={ink}>
            {kind === 'zoneline' ? 'to…' : 'Abc'}
          </text>
        </>
      ) : (
        <>
          <path d={shape.map((stroke) => `M${stroke.map(([x, y]) => `${(13 + x * 9).toFixed(1)} ${(14 + y * 9).toFixed(1)}`).join('L')}`).join('')} fill="none" stroke={ink} strokeWidth={shape.length > 1 ? 1.5 : 2} strokeLinejoin="round" />
          {plus(28)}
        </>
      )}
    </svg>
  )
}

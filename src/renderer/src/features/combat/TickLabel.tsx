// The name end of a bar that holds ticks, for the Combat tab and the overlay (no MUI: the overlay has
// none). When the bar is narrow the sizes go first, then the name is cut, and the tick count stays. The sizes
// take only the room left over (`1 1 0`): a big flex-shrink on them still cut the name by part of a pixel.

import type { CSSProperties, JSX, ReactNode } from 'react'

const CUT: CSSProperties = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

export function TickLabel({ name, ticks, rest }: { name: ReactNode; ticks: ReactNode; rest: ReactNode }): JSX.Element {
  return (
    <span style={{ display: 'flex', minWidth: 0 }}>
      <span style={{ ...CUT, flex: '0 1 auto' }}>{name}</span>
      <span style={{ flex: 'none', whiteSpace: 'nowrap' }}>{ticks}</span>
      <span style={{ ...CUT, flex: '1 1 0' }}>{rest}</span>
    </span>
  )
}

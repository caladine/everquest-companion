// itemWindowParts.tsx — the item window's palette and its two line primitives (ItemWindow.tsx draws with them).
//
// Its own file since 2026-12-22 (the Donor review's narrowed Class line took ItemWindow.tsx over its size bar): the
// palette is read by surfaces that draw no window (the Bazaar, the slot grid, the faction panel; they import it through
// ItemWindow.tsx, which re-exports it), and a Row or a Line is one stat or one text line in the window's type.

import type { JSX } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { goodBadVar } from '@shared/goodBad'

/** Item-window palette. All foregrounds ≥ 7:1 on `bg` (AA at any size, AAA for body). */
export const EQ_ITEM_COLORS = {
  bg: '#0f1017',
  border: '#8a6f24',
  name: '#5fe08a', // item name — green, as in game
  text: '#e9eaf2', // flags + flavor — white
  label: '#a8b0c6', // stat labels — muted
  value: '#e9eaf2',
  effect: '#f08ae0', // effects + filled exaltations — magenta
  ratio: '#ff8079', // damage ratio — red
  meter: '#d9b25f',
  amplified: '#ffe066', // an attribute's amplified part — yellow, as in game
  // the Class line a donor's exaltation narrowed: ours, not the game's. A coral red, the app's "bad" role, far from the
  // amplified yellow; the colorblind look's orange (shared/goodBad.ts). The ⚠ and "(narrowed)" carry it without colour.
  narrowed: goodBadVar('bad', '#ff7b7b')
} as const

export const MONO = '"Consolas","Courier New",monospace'

export function Row({
  label,
  value,
  apart,
  calculated,
  color,
  compact
}: {
  label?: string
  value: string
  /** an amplified attribute's part, drawn after the value in yellow, as the game does (`16 +1`) */
  apart?: string
  /** the value is the app's, not the page's: drawn in italics, this its hover */
  calculated?: string
  color?: string
  compact?: boolean
}): JSX.Element {
  return (
    <Stack direction="row" spacing={1} title={calculated} data-testid={calculated === undefined ? undefined : 'item-calculated'} sx={{ justifyContent: 'space-between', lineHeight: 1.45 }}>
      {label && (
        <Typography component="span" sx={{ color: EQ_ITEM_COLORS.label, fontSize: compact ? 11 : 12, fontFamily: MONO }}>
          {label}
        </Typography>
      )}
      <Typography
        component="span"
        sx={{
          color: color ?? EQ_ITEM_COLORS.value,
          fontSize: compact ? 11 : 12,
          fontFamily: MONO,
          fontStyle: calculated === undefined ? 'normal' : 'italic',
          textAlign: 'right',
          whiteSpace: 'nowrap'
        }}
      >
        {value}
        {apart !== undefined && (
          <Box component="span" title={`${apart} from its Amplification Exaltation`} sx={{ color: EQ_ITEM_COLORS.amplified, ml: 0.5 }}>
            {apart}
          </Box>
        )}
      </Typography>
    </Stack>
  )
}

export function Line({ children, color, compact }: { children: React.ReactNode; color?: string; compact?: boolean }): JSX.Element {
  return (
    <Typography
      component="div"
      sx={{ color: color ?? EQ_ITEM_COLORS.text, fontSize: compact ? 11 : 12, fontFamily: MONO, lineHeight: 1.45 }}
    >
      {children}
    </Typography>
  )
}

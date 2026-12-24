// lib/MoreNames.tsx — what a capped list of names says about the ones it does not show: " +N more", the whole list on
// hover (the app's Tooltip, so the anchor wears the hand). Nothing when every name is shown. Used by the item and mob
// pages' zone lists (owner Q41, 2026-12-22: at most three zones a row).

import type { JSX } from 'react'
import { Box } from '@mui/material'
import { Tooltip } from './Tooltip'

export function MoreNames({ names, shown, testId }: { names: readonly string[]; shown: number; testId?: string }): JSX.Element | null {
  const rest = names.length - shown
  if (rest <= 0) return null
  return (
    <Tooltip title={names.join(', ')}>
      <Box component="span" data-testid={testId} sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
        {` +${String(rest)} more`}
      </Box>
    </Tooltip>
  )
}

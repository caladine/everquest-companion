// lib/WikiShareFigure.tsx — the wiki drop database's figure for one item off one mob, small and grey beside the page's
// own: "wiki 12%" (shared/wikiDrops.ts `wikiShareText`); the hover says of what, where, from which data pack, and that it
// is a share of reported loot, never a chance per kill. One look on the mob page's drop rows and the item page's Who
// drops it (owner Q41, 2026-12-22).

import type { JSX } from 'react'
import { Typography } from '@mui/material'
import { wikiShareText, wikiShareTooltip, type WikiShare } from '@shared/wikiDrops'
import { Tooltip } from './Tooltip'

export function WikiShareFigure({ share, zones, testId }: { share: Pick<WikiShare, 'reports' | 'total' | 'asOf'>; zones: readonly string[]; testId: string }): JSX.Element {
  return (
    <Tooltip title={wikiShareTooltip(share, zones)}>
      <Typography variant="caption" component="span" data-testid={testId} sx={{ color: 'text.secondary', flexShrink: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {wikiShareText(share)}
      </Typography>
    </Tooltip>
  )
}

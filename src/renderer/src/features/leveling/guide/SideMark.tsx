// leveling/guide/SideMark.tsx — the S / G badge after a rate: white letter on the Solo / Group
// switch's hue (guideColors.ts MODE_BADGE). One badge for the Guide's route strip and Maps > Where to
// level's "Where next" list (RULES.md rule 21).

import type { JSX } from 'react'
import { Box } from '@mui/material'
import type { GuideMode } from '@shared/levelingGuide'
import { MODE_BADGE } from './guideColors'

export default function SideMark({ side, testId }: { side: GuideMode; testId: string }): JSX.Element {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{ ml: 0.5, px: '3px', borderRadius: '4px', fontSize: 10, fontWeight: 800, bgcolor: MODE_BADGE[side].bg, color: MODE_BADGE[side].fg }}
    >
      {side}
    </Box>
  )
}

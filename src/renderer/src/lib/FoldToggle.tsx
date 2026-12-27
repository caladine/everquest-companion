// lib/FoldToggle.tsx — a folded list's one line: its words and a chevron, a click opens and shuts it. Drawn quiet (caption,
// secondary text, the accent on hover) so a fold reads as more of the list, not a new control. Taken out of
// SpellScrollsFold (2026-12-22) for the item and mob pages' "Also reported to the wiki" (owner Q41).

import type { JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'

export function FoldToggle({
  label,
  open,
  onToggle,
  testId,
  title,
  px = 0,
  strong = false
}: {
  label: string
  open: boolean
  onToggle: () => void
  testId: string
  /** what the fold holds, on hover */
  title?: string
  px?: number
  /** the size and colour of body text, for a fold whose words are the answer ("Compare with WSM: Combat (3 different)") */
  strong?: boolean
}): JSX.Element {
  return (
    <Stack
      direction="row"
      role="button"
      tabIndex={0}
      aria-expanded={open}
      title={title}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggle()
        }
      }}
      data-testid={testId}
      sx={{ px, alignItems: 'center', display: 'inline-flex', cursor: 'pointer', color: strong ? 'text.primary' : 'text.secondary', '&:hover': { color: 'primary.main' } }}
    >
      <Typography variant={strong ? 'body2' : 'caption'}>{label}</Typography>
      <ExpandMoreIcon fontSize="inherit" sx={{ transition: 'transform 120ms', transform: open ? 'rotate(180deg)' : undefined }} />
    </Stack>
  )
}

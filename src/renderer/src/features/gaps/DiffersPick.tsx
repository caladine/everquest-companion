// DiffersPick — the fields where the wiki page and the player's log say two different things, side by side, each
// with one button that puts the player's value in the copied page or gives the wiki's back (owner, 2026-12-23:
// "if we have new verifiable data that contradicts the wiki even an empty field may need an update").

import { type JSX } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import type { PageMerge } from '@shared/gapPageMerge'

export function DiffersPick({ differs, onUse }: { differs: PageMerge['differs']; onUse: (field: string, use: boolean) => void }): JSX.Element | null {
  if (differs.length === 0) return null
  return (
    <Stack spacing={1} data-testid="mob-copy-differs">
      <Typography variant="overline">Your log says otherwise</Typography>
      {differs.map((d) => (
        <Stack key={d.field} direction="row" spacing={1.5} sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(255, 193, 7, 0.1)', alignItems: 'center' }} data-testid="mob-copy-differ">
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {d.field}
            </Typography>
            <Typography variant="body2" sx={d.used ? { color: 'text.disabled', textDecoration: 'line-through' } : {}}>
              Wiki: {d.page}
            </Typography>
            <Typography variant="body2" sx={d.used ? {} : { color: 'text.secondary' }}>
              {d.mine === undefined ? `Yours: ${d.value}` : `Yours: ${d.mine}, so the page would say ${d.value}`}
            </Typography>
          </Box>
          <Button size="small" variant="outlined" sx={{ flexShrink: 0 }} onClick={() => onUse(d.field, !d.used)} data-testid="mob-copy-use">
            {d.used ? "Keep the wiki's" : 'Use yours'}
          </Button>
        </Stack>
      ))}
    </Stack>
  )
}

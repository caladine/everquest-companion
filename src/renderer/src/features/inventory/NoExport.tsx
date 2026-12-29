// inventory/NoExport.tsx — no inventory export yet: the one thing to type, on the List and on Cleanup.

import type { JSX } from 'react'
import { Typography } from '@mui/material'
import { GameCommand } from '../../lib/GameCommand'

export function NoExport(): JSX.Element {
  return (
    <Typography variant="body2" data-testid="inventory-none" sx={{ color: 'text.secondary' }}>
      Type <GameCommand cmd="/outputfile inventory" /> in EverQuest and everything you hold is listed here. Open your bank, Dragon&apos;s Hoard and tradeskill depot first: the game
      leaves out what is closed.
    </Typography>
  )
}

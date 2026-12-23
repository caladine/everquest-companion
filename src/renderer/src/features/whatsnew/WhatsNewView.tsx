// WhatsNewView - the sidebar's What's new page (owner, 2026-12-23: "a dedicated what's new page on the
// side not just hidden in prefences"). The standing notices, then the same panel Preferences > What's
// new draws: one source, one look. The page keeps the window's height, so the history scrolls inside
// the panel and never the page (WhatsNewPanel.tsx).

import type { JSX } from 'react'
import { Box, Paper } from '@mui/material'
import { AreaTitle } from '../../components/AreaTitle'
import { VIEW_LABELS } from '../../appViews'
import { FILL_ROOT_SX } from '../preferences/PrefSectionBlock'
import { StandingNotices } from './StandingNotices'
import { WhatsNewPanel } from './WhatsNewPanel'

export default function WhatsNewView({
  onOpenPrefs
}: {
  /** Opens a Preferences section: where a notice's button goes. */
  onOpenPrefs: (section: string) => void
}): JSX.Element {
  return (
    <Box data-testid="whats-new-view" sx={{ ...FILL_ROOT_SX, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <AreaTitle title={VIEW_LABELS.whatsnew} />
      <StandingNotices onOpenPrefs={onOpenPrefs} />
      <Paper variant="outlined" sx={{ p: 1.5, flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <WhatsNewPanel />
      </Paper>
    </Box>
  )
}

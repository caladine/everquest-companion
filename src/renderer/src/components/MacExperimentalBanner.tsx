// MacExperimentalBanner.tsx: the Mac build says it is experimental, on every tab (owner, 2026-12-29: "make sure the mac
// version has a banner"). The owner asked for it to be there, so it has no close button. A fixed band above the page, like
// LogReadBand. Windows and Linux draw nothing.

import type { JSX } from 'react'
import { Box, Link, Typography } from '@mui/material'
import { ISSUES_URL } from '../../../shared/issueLink'
import { hostPlatform, type HostPlatform } from '../lib/hostPlatform'

export function MacExperimentalBanner({ platform = hostPlatform() }: { platform?: HostPlatform }): JSX.Element | null {
  if (platform !== 'mac') return null
  return (
    <Box
      role="note"
      data-testid="mac-experimental-banner"
      sx={{ flexShrink: 0, px: 2, py: 0.5, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
    >
      <Typography variant="body2">
        <Box component="span" sx={{ color: 'warning.main', fontWeight: 600 }}>
          Experimental:
        </Box>{' '}
        please{' '}
        <Link href={ISSUES_URL} target="_blank" rel="noreferrer" data-testid="mac-experimental-banner-link">
          report Mac issues
        </Link>
        . kaltinril doesn&apos;t have a Mac to test with.
      </Typography>
    </Box>
  )
}

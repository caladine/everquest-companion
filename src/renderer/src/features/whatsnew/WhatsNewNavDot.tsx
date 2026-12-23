// The What's new sidebar row's unread mark: a small dot, gone once the page has been opened. The rule
// is shared/whatsNewPage.ts `whatsNewUnread`. In the boot chunk with the menu, so it never imports the
// notes. Its test id does not start with `nav-`: that prefix is the menu's rows.

import type { JSX } from 'react'
import { Box } from '@mui/material'
import { useWhatsNewUnread } from './session'

export default function WhatsNewNavDot(): JSX.Element | null {
  if (!useWhatsNewUnread()) return null
  return (
    <Box
      component="span"
      role="img"
      aria-label="Not read yet"
      title="Not read yet"
      data-testid="whats-new-unread"
      sx={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', bgcolor: 'primary.main' }}
    />
  )
}

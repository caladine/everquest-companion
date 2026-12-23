// The standing notices at the top of the What's new page (shared/whatsNewPage.ts): short notes tied to
// no release. Each can be hidden, and the choice is kept; one line under them brings hidden ones back
// ("Nothing is hidden without a way back"). Drawing them is reading them.

import { type JSX, useEffect } from 'react'
import { Alert, AlertTitle, Box, Button, Link, Stack, Typography } from '@mui/material'
import { hiddenNoticeCount, shownNotices, type StandingNotice } from '@shared/whatsNewPage'
import { hideNotice, markNoticesRead, showHiddenNotices, useWhatsNewRead } from './session'

function Notice({ notice, onOpenPrefs }: { notice: StandingNotice; onOpenPrefs: (section: string) => void }): JSX.Element {
  const { action } = notice
  return (
    <Alert
      severity="info"
      variant="outlined"
      closeText="Hide this notice"
      onClose={() => hideNotice(notice.id)}
      data-testid={`whats-new-notice-${notice.id}`}
    >
      <AlertTitle sx={{ mb: 0.25 }}>{notice.title}</AlertTitle>
      {notice.lines.map((line) => (
        <Typography key={line} variant="body2">
          {line}
        </Typography>
      ))}
      {action !== undefined && (
        <Button
          size="small"
          variant="outlined"
          sx={{ mt: 1 }}
          data-testid={`whats-new-notice-open-${notice.id}`}
          onClick={() => onOpenPrefs(action.prefsSection)}
        >
          {action.label}
        </Button>
      )}
    </Alert>
  )
}

export function StandingNotices({ onOpenPrefs }: { onOpenPrefs: (section: string) => void }): JSX.Element | null {
  const read = useWhatsNewRead()
  useEffect(markNoticesRead, [])
  const shown = shownNotices(read)
  const hidden = hiddenNoticeCount(read)
  if (shown.length + hidden === 0) return null
  return (
    <Stack spacing={1} sx={{ flexShrink: 0 }} data-testid="whats-new-notices">
      {shown.map((n) => (
        <Notice key={n.id} notice={n} onOpenPrefs={onOpenPrefs} />
      ))}
      {hidden > 0 && (
        <Box>
          <Link component="button" type="button" variant="caption" data-testid="whats-new-notices-show" onClick={showHiddenNotices}>
            Show hidden notices ({hidden})
          </Link>
        </Box>
      )}
    </Stack>
  )
}

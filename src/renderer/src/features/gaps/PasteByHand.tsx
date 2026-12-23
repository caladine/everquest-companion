// PasteByHand — pieces of a page the player pastes one at a time, each with why the app did not place it
// and its own copy button (MobCopyDialog.tsx, ShippedMobCopy.tsx).

import { useState, type JSX } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { copyText } from '../../lib/clipboard'

export interface HandPiece {
  field: string
  why: string
  text: string
}

export function PasteByHand({ title, pieces, testId }: { title: string; pieces: readonly HandPiece[]; testId: string }): JSX.Element | null {
  const [copiedField, setCopiedField] = useState<string | null>(null)
  if (pieces.length === 0) return null
  return (
    <Stack spacing={1} data-testid={testId}>
      <Typography variant="overline">{title}</Typography>
      {pieces.map((l) => (
        <Stack key={l.field} spacing={0.5} sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(255, 193, 7, 0.1)' }}>
          <Typography variant="body2">
            <strong>{l.field}</strong> {l.why}
          </Typography>
          <Box component="pre" sx={{ m: 0, p: 1, fontSize: 12, whiteSpace: 'pre-wrap', bgcolor: 'background.default', borderRadius: 1 }}>
            {l.text}
          </Box>
          <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => void copyText(l.text).then((ok) => setCopiedField(ok ? l.field : null))}>
            {copiedField === l.field ? 'Copied' : 'Copy these lines'}
          </Button>
        </Stack>
      ))}
    </Stack>
  )
}

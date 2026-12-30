// tradeskills/MaterialKind.tsx — where a material that is a kind of item comes from: the items its
// recipe's page says work, a few as item links and the rest on hover (shared/tradeskillKinds.ts).
// A kind has no wiki words, merchants or drops of its own; each item's page has them.

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import { capped } from '@shared/tradeskillBook'
import { KIND_UNLISTED_TEXT, type KindMember } from '@shared/tradeskillKinds'
import { Tooltip } from '../../lib/Tooltip'
import { ItemLink } from './tradeskillLinks'

const SHOWN = 4

export function MaterialKind({ members }: { members: readonly KindMember[] }): JSX.Element {
  const { shown, more } = capped(members, SHOWN)
  return (
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }} data-testid="tradeskill-material-kind">
      {members.length === 0 ? KIND_UNLISTED_TEXT : 'Any of: '}
      {shown.map((member, i) => (
        <span key={member.key}>
          {i > 0 && ', '}
          <ItemLink name={member.name} recipe={false} />
        </span>
      ))}
      {more > 0 && (
        <Tooltip title={members.slice(SHOWN).map((member) => member.name).join(', ')}>
          <Box component="span" data-testid="tradeskill-material-kind-more">{` +${String(more)} more`}</Box>
        </Tooltip>
      )}
    </Typography>
  )
}

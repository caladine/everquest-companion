// ShippedMobCopy — a Mobs or Merchants row's Copy with no usable wiki key (owner, 2026-12-23): the wiki was
// not asked, so the app's own data answers (shared/gapShipped.ts). Only list lines the page
// lacked when the data was built go on the clipboard, never the page; what the data cannot tell is said.

import type { JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import { pieceText, shippedMobCopy, type KeyMiss, type ShippedMobCopy } from '@shared/gapShipped'
import type { LevelSay } from '@shared/gapLevels'
import { PasteByHand, type HandPiece } from './PasteByHand'
import { shippedDay, type ShippedRead } from './shippedRead'
import { WikiKeyLine } from './WikiKeyLine'

/** unlisted: no page as of the build; lacks: the page's pieces; unread: the app's own data failed. */
export type ShippedMob =
  | { kind: 'unlisted'; title: string; miss: KeyMiss; text: string; day: string }
  | { kind: 'lacks'; title: string; miss: KeyMiss; copy: ShippedMobCopy; held: boolean; day: string }
  | { kind: 'unread'; title: string; miss: KeyMiss; text: string }

export function shippedMobOf(read: ShippedRead, title: string, draft: string, say: LevelSay | undefined): ShippedMob {
  const { miss, shipped } = read
  if (shipped === null) return { kind: 'unread', title, miss, text: draft }
  if (shipped.page === undefined) return { kind: 'unlisted', title, miss, text: draft, day: shippedDay(shipped.titlesAt) }
  return { kind: 'lacks', title: shipped.page, miss, copy: shippedMobCopy(shipped.mob, draft, say), held: shipped.mob !== undefined, day: shippedDay(shipped.mob === undefined ? shipped.titlesAt : shipped.dataAt) }
}

/** What goes on the clipboard; undefined when the data shows nothing to add. */
export function shippedMobText(m: ShippedMob): string | undefined {
  if (m.kind !== 'lacks') return m.text
  return m.copy.lacks.length === 0 ? undefined : `${m.copy.lacks.map(pieceText).join('\n')}\n`
}

function leadWords(m: ShippedMob): string {
  if (m.kind === 'unread') return "The wiki was not read, and the app's own wiki data could not be opened: the page from your log alone is on your clipboard. Check the wiki before you make a page."
  if (m.kind === 'unlisted') return `No page on the wiki as of ${m.day}. The whole new page is on your clipboard. Check the wiki first: someone may have made it since.`
  if (!m.held) return `The wiki has a page by this title (as of ${m.day}), but the app holds no copy of its fields. Look at the page before you add any of these.`
  const names = m.copy.lacks.map((p) => p.field).join(', ')
  return names === ''
    ? `The app's copy of this page, from ${m.day}, shows nothing to add from your log.`
    : `The app's copy of this page, from ${m.day}, lacks: ${names}. Only those are on your clipboard, not the whole page. Look at the page first: someone may have filled it since.`
}

const OWN_WORDS = "is the page's own words, so the app never writes it."
const NOT_KNOWN = "is not in the app's data: the page may already have it."

const handPieces = (c: ShippedMobCopy, day: string): HandPiece[] => [
  ...c.stated.map((p) => ({ field: p.field, why: `was filled on ${day}: ${p.page}`, text: pieceText(p) })),
  ...c.unknown.map((p) => ({ field: p.field, why: p.field === 'description' ? OWN_WORDS : NOT_KNOWN, text: pieceText(p) }))
]

export function ShippedMobLead({ mob }: { mob: ShippedMob }): JSX.Element {
  return (
    <Stack spacing={1}>
      <Typography variant="body2" sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(33, 150, 243, 0.12)' }} data-testid="mob-copy-lead">
        {leadWords(mob)}
      </Typography>
      <WikiKeyLine miss={mob.miss} />
      {mob.kind === 'lacks' && <PasteByHand title="Check the page first" pieces={handPieces(mob.copy, mob.day)} testId="mob-copy-check" />}
    </Stack>
  )
}

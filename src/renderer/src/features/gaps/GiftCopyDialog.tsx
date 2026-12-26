// GiftCopyDialog — Copy on a Drops row that adds the NPC that handed an item over to the item's page
// (owner, 2026-12-05: "sure", an Update row for a known item whose page lacks its giver, "shown as a
// reviewable diff"; shared/gapGiftUpdates.ts). The click reads the item's page once, through the same
// door as a Mobs row's Copy (MobCopyDialog.tsx: one fetch by the page's title, kept half an hour,
// counted in the wiki ledger), adds the row's lines to its `|dropsfrom` (shared/gapDropsFromMerge.ts),
// puts the whole page on the clipboard and shows what changed, marked as read from the log. With the
// wiki out of reach, no page or no item box: the lines alone, said so. With no usable wiki key (owner,
// 2026-12-23) nothing is read: the lines the app's own copy of the page lacks (shared/gapShipped.ts).

import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import type { GapRow } from '@shared/gaps'
import type { MobPageRead } from '@shared/gapPageMerge'
import { draftDropsLines, mergeDropsFrom, type DropsMerge } from '@shared/gapDropsFromMerge'
import { wikiEditUrl } from '@shared/gapUrls'
import { foldDiff, lineDiff } from '@shared/wikiPublish'
import { copyText } from '../../lib/clipboard'
import { formatTime } from '../../lib/formatDate'
import { shippedDropsCopy, type KeyMiss } from '@shared/gapShipped'
import { DiffBox } from './PublishDialog'
import { readShipped, shippedDay, type ShippedRead } from './shippedRead'
import { WikiKeyLine } from './WikiKeyLine'

/** What the dialog is showing: still reading, the wiki's answer, or the app's own data. */
export type GiftRead = { state: 'reading' } | { state: 'read'; page: Exclude<MobPageRead, { notAsked: unknown }> } | ShippedRead

/** The one read, on the click, always by the item page's own title (never a search). */
export function readGiftPage(row: GapRow, title: string, onRead: (r: GiftRead) => void): void {
  onRead({ state: 'reading' })
  window.eq
    .gapMobPageRead(row.name, title)
    .then(async (page) => onRead('notAsked' in page ? await readShipped(page.notAsked, 'item', row.name, title) : { state: 'read', page }))
    .catch(() => onRead({ state: 'read', page: { offline: true } }))
}

/** What the read makes of the row's lines: the page with them added, or the lines alone and why. */
type GiftCopy =
  | { kind: 'none' }
  | { kind: 'merged'; title: string; old: string; merge: Extract<DropsMerge, { kind: 'merged' }>; at: number }
  | { kind: 'lines'; why: 'offline' | 'noPage' | 'noTemplate'; title: string; text: string; at?: number }
  | { kind: 'shipped'; miss: KeyMiss; title: string; words: string; text?: string }

const clock = (at: number): string => formatTime(at, { hour: '2-digit', minute: '2-digit' })

/** The lines the app's own copy of the page lacks, and how sure that is. */
function shippedOf(read: ShippedRead, title: string, draft: string): GiftCopy {
  const { miss, shipped } = read
  const head = { kind: 'shipped' as const, miss, title: shipped?.page ?? title }
  if (shipped === null) return { ...head, words: "The wiki was not read, and the app's own wiki data could not be opened: the dropsfrom lines from your log are on your clipboard. Check the page before you add them.", text: draft }
  if (shipped.page === undefined) return { ...head, words: `No page by this title on the wiki as of ${shippedDay(shipped.titlesAt)}: the dropsfrom lines from your log are on your clipboard. Check the wiki first.`, text: draft }
  const drops = shippedDropsCopy(shipped.dropsFrom, draft)
  if (!drops.known) return { ...head, words: "The app holds no copy of this page's dropsfrom: the lines from your log are on your clipboard. Look at the page before you add them.", text: drops.text }
  const day = shippedDay(shipped.dataAt)
  if (drops.added === 0) return { ...head, words: `The app's copy of this page, from ${day}, already names ${draftDropsLines(draft).length === 1 ? 'this' : 'these'} under dropsfrom. Nothing to add.` }
  return { ...head, words: `The app's copy of this page, from ${day}, lacks ${String(drops.added)} ${drops.added === 1 ? 'line' : 'lines'} under dropsfrom: only that is on your clipboard, not the whole page. Look at the page first, then add it by hand.`, text: drops.text }
}

function copyOf(read: GiftRead, title: string, draft: string): GiftCopy | undefined {
  if (draftDropsLines(draft).length === 0) return { kind: 'none' }
  if (read.state === 'reading') return undefined
  if (read.state === 'shipped') return shippedOf(read, title, draft)
  const page = read.page
  if ('offline' in page) return { kind: 'lines', why: 'offline', title, text: draft }
  if (!page.found) return { kind: 'lines', why: 'noPage', title, text: draft, at: page.at }
  const merge = mergeDropsFrom(page.wikitext, draftDropsLines(draft))
  if (merge.kind === 'noTemplate') return { kind: 'lines', why: 'noTemplate', title: page.title, text: draft, at: page.at }
  return { kind: 'merged', title: page.title, old: page.wikitext, merge, at: page.at }
}

/** What goes on the clipboard: the whole page when lines were added, the lines when the page could not take them, nothing else. */
const clipboardOf = (c: GiftCopy | undefined): string | undefined => (c?.kind === 'merged' ? (c.merge.added.length > 0 ? c.merge.text : undefined) : c?.kind === 'lines' || c?.kind === 'shipped' ? c.text : undefined)

const LINES_WHY: Record<Extract<GiftCopy, { kind: 'lines' }>['why'], string> = {
  offline: "Couldn't reach the wiki: the dropsfrom lines from your log are on your clipboard. Add them under the page's dropsfrom by hand.",
  noPage: 'The wiki has no page by this title right now: the dropsfrom lines from your log are on your clipboard.',
  noTemplate: 'The page has no item box to add to: the dropsfrom lines from your log are on your clipboard to add by hand.'
}

function Lead({ copy }: { copy: GiftCopy }): JSX.Element {
  if (copy.kind === 'merged') {
    const n = copy.merge.added.length
    const words =
      n === 0
        ? `Page read on the wiki as of ${clock(copy.at)}: its dropsfrom already names ${copy.merge.already.length === 1 ? 'this' : 'these'}. Nothing to add; mark the row done.`
        : `Page read on the wiki as of ${clock(copy.at)}. The whole page is on your clipboard with ${String(n)} ${n === 1 ? 'line' : 'lines'} added under dropsfrom; nothing else changed. Paste over the page in Edit page.`
    return (
      <Stack spacing={0.5} sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(76, 175, 80, 0.14)' }} data-testid="gift-copy-lead">
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {words}
        </Typography>
        {n > 0 && (
          <Typography variant="caption" sx={{ color: 'warning.main' }}>
            From your log, check before saving.
          </Typography>
        )}
      </Stack>
    )
  }
  if (copy.kind === 'shipped') {
    return (
      <Stack spacing={1}>
        <Typography variant="body2" sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(33, 150, 243, 0.12)' }} data-testid="gift-copy-lead">
          {copy.words}
        </Typography>
        <WikiKeyLine miss={copy.miss} />
      </Stack>
    )
  }
  const text = copy.kind === 'none' ? 'You left the giver out of the page, so there is nothing to add. Put it back in the details to copy it.' : LINES_WHY[copy.why]
  return (
    <Typography variant="body2" sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(33, 150, 243, 0.12)' }} data-testid="gift-copy-lead">
      {text}
    </Typography>
  )
}

/** The review: the page's lines that changed, folded around (wikiPublish.ts `foldDiff`), or the lines alone. */
function Shown({ copy }: { copy: GiftCopy }): JSX.Element | null {
  if (copy.kind === 'merged' && copy.merge.added.length > 0) return <DiffBox lines={foldDiff(lineDiff(copy.old, copy.merge.text))} testId="gift-copy-diff" />
  const text = copy.kind === 'lines' || copy.kind === 'shipped' ? copy.text : undefined
  if (text === undefined) return null
  return (
    <Box component="pre" data-testid="gift-copy-text" sx={{ m: 0, p: 1, maxHeight: '40vh', overflow: 'auto', fontSize: 12, whiteSpace: 'pre-wrap', bgcolor: 'background.default', borderRadius: 1 }}>
      {text}
    </Box>
  )
}

export function GiftCopyDialog({ row, read, title, draft, onClose }: { row: GapRow; read: GiftRead; title: string; draft: () => string; onClose: () => void }): JSX.Element {
  const [copied, setCopied] = useState(false)
  // Merged once per answer: `draft` is a new closure on each parent render (MobCopyDialog's reason).
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  })
  const copy = useMemo(() => copyOf(read, title, draftRef.current()), [read, title])
  const text = clipboardOf(copy)
  // The click's promise: the text is on the clipboard as soon as the read answers.
  useEffect(() => {
    if (text !== undefined) void copyText(text).then(setCopied)
  }, [text])
  const shown = copy === undefined || copy.kind === 'none' ? title : copy.title
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth data-testid="gift-copy-dialog" onClick={(e) => e.stopPropagation()}>
      <DialogTitle>{shown}</DialogTitle>
      <DialogContent>
        {copy === undefined ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <CircularProgress size={16} />
            <Typography variant="body2">Reading the wiki page for {row.name}…</Typography>
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <Lead copy={copy} />
            <Shown copy={copy} />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button href={wikiEditUrl(shown)} target="_blank" rel="noreferrer" disabled={copy === undefined}>
          Edit item page
        </Button>
        <Button
          variant="contained"
          disabled={text === undefined}
          data-testid="gift-copy-copy"
          onClick={() => {
            if (text !== undefined) void copyText(text).then(setCopied)
          }}
        >
          {copied ? 'Copied' : 'Copy again'}
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

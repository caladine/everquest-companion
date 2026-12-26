// MobCopyDialog — Copy on a Mobs or Merchants row (owner, 2026-11-10: "click copy ... it should do the
// fresh fetch of the page, compare and validate, and give me the updated full wiki to just copy/paste
// into place. I don't want to be doing surgery on the page if I don't have to"). The click reads the
// mob's page off the wiki once; with a page, only its empty fields take the draft's values and the
// whole page goes on the clipboard, what the page did not take set aside below ("Exceptions:
// individual currently EMPTY fields ... just give me that section and make sure I know that's the
// reason"); with none, the new page as before; with the wiki out of reach, the draft, said so. With no
// usable wiki key (owner, 2026-12-23) nothing is read: ShippedMobCopy.tsx answers from the app's data.

import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import type { GapRow } from '@shared/gaps'
import { fieldSection, mergeMobPage, type MobPageRead, type PageMerge } from '@shared/gapPageMerge'
import { levelSay } from '@shared/gapLevelUpdates'
import type { LevelSay } from '@shared/gapLevels'
import { wikiCreateUrl, wikiEditUrl } from '@shared/gapUrls'
import { hasMobTemplate } from '@shared/wikiTemplates'
import { copyText } from '../../lib/clipboard'
import { formatTime } from '../../lib/formatDate'
import { noteGapVerdict } from '../../lib/gapVerdicts'
import { lookupVerdict } from '@shared/gapExistingPage'
import { DiffersPick } from './DiffersPick'
import { PasteByHand } from './PasteByHand'
import { readShipped, type ShippedRead } from './shippedRead'
import { ShippedMobLead, shippedMobOf, shippedMobText, type ShippedMob } from './ShippedMobCopy'

/** The wiki's answer, once it was asked. */
type LivePage = Exclude<MobPageRead, { notAsked: unknown }>

/** What the dialog is showing: still reading, the wiki's answer, or the app's own data. */
export type MobRead = { state: 'reading' } | { state: 'read'; page: LivePage } | ShippedRead

/** The row learns that a page was listed under its name, never that none was: the wiki was not asked. */
function noteListed(row: GapRow, title: string, page: string | undefined): void {
  if (page === undefined) return
  const verdict = title === row.name ? lookupVerdict(row.name, { page }) : 'hasPage'
  if (verdict !== 'unchecked') noteGapVerdict(row.domain, row.name, verdict)
}

/** The one read, on the click: by the page title the row would make, else by the mob's name. */
export function readMobPage(row: GapRow, title: string, onRead: (r: MobRead) => void): void {
  onRead({ state: 'reading' })
  const asked = title === row.name ? undefined : title
  window.eq
    .gapMobPageRead(row.name, asked)
    .then(async (page) => {
      if ('notAsked' in page) {
        const read = await readShipped(page.notAsked, 'mob', row.name, asked)
        noteListed(row, title, read.shipped?.page)
        onRead(read)
        return
      }
      if ('found' in page) noteGapVerdict(row.domain, row.name, page.found ? 'hasPage' : 'noPage')
      onRead({ state: 'read', page })
    })
    .catch(() => onRead({ state: 'read', page: { offline: true } }))
}

/** The copy made of the read: the merged page, the draft as a new page, or the draft with the wiki out of reach. */
type MobCopy = { kind: 'merged'; title: string; merge: PageMerge; at: number } | { kind: 'draft'; title: string; text: string; at: number } | { kind: 'offline'; title: string; text: string } | { kind: 'freeText'; title: string; text: string } | { kind: 'shipped'; title: string; mob: ShippedMob }

/** When the page was read, as a clock time: a read answers the row's clicks for a while (mobLookup.ts READ_KEEP_MS). */
const clock = (at: number): string => formatTime(at, { hour: '2-digit', minute: '2-digit' })

const NONE: ReadonlySet<string> = new Set()

function copyOf(read: MobRead, title: string, draft: string, { use, say }: { use: ReadonlySet<string>; say: LevelSay | undefined }): MobCopy | undefined {
  if (read.state === 'reading') return undefined
  if (read.state === 'shipped') {
    const mob = shippedMobOf(read, title, draft, say)
    return { kind: 'shipped', title: mob.title, mob }
  }
  const page = read.page
  if ('offline' in page) return { kind: 'offline', title, text: draft }
  if (!page.found) return { kind: 'draft', title, text: draft, at: page.at }
  if (!hasMobTemplate(page.wikitext)) return { kind: 'freeText', title: page.title, text: draft }
  return { kind: 'merged', title: page.title, merge: mergeMobPage(page.wikitext, draft, use, say), at: page.at }
}

/** What goes on the clipboard; undefined when there is nothing to add. */
const clipboardText = (c: MobCopy): string | undefined => (c.kind === 'merged' ? c.merge.text : c.kind === 'shipped' ? shippedMobText(c.mob) : c.text)

/** Whether the page is there to edit; else it is made. */
const pageThere = (c: MobCopy | undefined): boolean => c?.kind === 'merged' || c?.kind === 'freeText' || (c?.kind === 'shipped' && c.mob.kind === 'lacks')

const WHY: Record<PageMerge['leftover'][number]['why'], string> = {
  'has content': 'already has content, so the app did not touch it.',
  'no field': 'is not a field on this page, so the app did not add it.',
  'own words': "is the page's own words, so the app never writes it."
}

/** What the copied page took from the log, and that the rest is the page's own. */
function mergedWords(merge: PageMerge): string {
  const filled = merge.filled.length > 0 ? `Filled because they were empty: ${merge.filled.join(', ')}. ` : 'Nothing on the page was empty where your log has something. '
  return `${filled}${merge.used.length > 0 ? `Changed to yours: ${merge.used.join(', ')}. ` : ''}Everything else is word for word as the page had it. Paste over the page in Edit page; the wiki's own diff shows what moved.`
}

function Lead({ copy }: { copy: MobCopy }): JSX.Element {
  if (copy.kind === 'shipped') return <ShippedMobLead mob={copy.mob} />
  if (copy.kind === 'merged') {
    const n = copy.merge.filled.length
    const m = copy.merge.leftover.length + copy.merge.differs.length - copy.merge.used.length
    return (
      <Stack spacing={0.5} sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(76, 175, 80, 0.14)' }} data-testid="mob-copy-lead">
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Page found on the wiki as of {clock(copy.at)}. The whole page is on your clipboard with {n} {n === 1 ? 'field' : 'fields'} filled in
          {m > 0 ? `; ${String(m)} ${m === 1 ? 'field is' : 'fields are'} left for you below.` : '.'}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {mergedWords(copy.merge)}
        </Typography>
      </Stack>
    )
  }
  const words: Record<Exclude<MobCopy['kind'], 'merged' | 'shipped'>, string> = {
    draft: `No page on the wiki as of ${copy.kind === 'draft' ? clock(copy.at) : ''}. The whole new page is on your clipboard. (A read is kept for half an hour, so the wiki is not asked on every click.)`,
    offline: "Couldn't reach the wiki: the page from your log alone is on your clipboard. Check the wiki before you make a page.",
    freeText: `The wiki's page ${copy.title} is free text with no mob box, so nothing could be filled: the page from your log is on your clipboard to take fields from by hand.`
  }
  return (
    <Typography variant="body2" sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(33, 150, 243, 0.12)' }} data-testid="mob-copy-lead">
      {words[copy.kind]}
    </Typography>
  )
}

function Leftover({ merge }: { merge: PageMerge }): JSX.Element | null {
  return <PasteByHand title="Paste by hand" testId="mob-copy-leftover" pieces={merge.leftover.map((l) => ({ field: l.field, why: WHY[l.why], text: fieldSection(l.field, l.value) }))} />
}

export function MobCopyDialog({ row, read, title, draft, onClose }: { row: GapRow; read: MobRead; title: string; draft: () => string; onClose: () => void }): JSX.Element {
  const [copied, setCopied] = useState(false)
  // The fields the player took over the wiki's words; each change copies the page again.
  const [use, setUse] = useState(NONE)
  const onUse = (field: string, on: boolean): void => setUse((had) => new Set(on ? [...had, field] : [...had].filter((f) => f !== field)))
  // Merged once per answer, not on every render. `draft` is a new closure on every parent render, so
  // it is read through a ref: as a dependency it re-merged each render and the effect below put the
  // whole page back on the clipboard, over a field the player had just copied by hand.
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  })
  const say = levelSay(row)
  const copy = useMemo(() => copyOf(read, title, draftRef.current(), { use, say }), [read, title, use, say])
  // The click's promise: the text is on the clipboard as soon as the read answers.
  const text = useMemo(() => (copy === undefined ? undefined : clipboardText(copy)), [copy])
  useEffect(() => {
    if (text !== undefined) void copyText(text).then(setCopied)
  }, [copy, text])
  const exists = pageThere(copy)
  const shown = copy?.title ?? title
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth data-testid="mob-copy-dialog" onClick={(e) => e.stopPropagation()}>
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
            {copy.kind === 'merged' && <DiffersPick differs={copy.merge.differs} onUse={onUse} />}
            {copy.kind === 'merged' && <Leftover merge={copy.merge} />}
            {text !== undefined && (
              <Box component="pre" data-testid="mob-copy-text" sx={{ m: 0, p: 1, maxHeight: '40vh', overflow: 'auto', fontSize: 12, whiteSpace: 'pre-wrap', bgcolor: 'background.default', borderRadius: 1 }}>
                {text}
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button href={exists ? wikiEditUrl(shown) : wikiCreateUrl(shown)} target="_blank" rel="noreferrer" disabled={copy === undefined}>
          {exists ? 'Edit page' : 'Create page'}
        </Button>
        <Button
          variant="contained"
          disabled={text === undefined}
          data-testid="mob-copy-copy"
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

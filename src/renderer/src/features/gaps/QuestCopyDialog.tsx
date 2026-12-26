// QuestCopyDialog — Copy on a Quests row (owner, 2026-10-23: "implement the diff idea"). The click
// reads the quest's page off the wiki once; this shows that page with what the log adds marked, what
// was added in words, and anything the log says otherwise (shown, never changed), then copies it.
// No page on the wiki: the new-page draft. The read failed: the offline text, said so. With no usable wiki
// key (owner, 2026-12-23) nothing is read: the lines the app's own copy of the page lacks
// (shared/gapQuestLacks.ts, its text from the Quests tab's Wiki guide).

import { createContext, useCallback, useContext, useMemo, useState, type JSX, type ReactNode } from 'react'
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import type { GapRow } from '@shared/gaps'
import { goodBadTint } from '@shared/goodBad'
import { questRowJournal, questRowLiveCopy, type LiveQuestPage, type QuestLiveCopy } from '@shared/gapQuestMerge'
import type { RowFactContext } from '@shared/gapQuestPage'
import { questPageTitle, type QuestCatalogEntry } from '@shared/gapQuests'
import type { KeyMiss } from '@shared/gapShipped'
import { wikiCreateUrl, wikiEditUrl } from '@shared/gapUrls'
import { copyText } from '../../lib/clipboard'
import { applyEditText } from '@shared/gapEdits'
import { noteQuestPage } from '../../lib/questLivePages'
import { questShippedCopy, type QuestShippedCopy } from '@shared/gapQuestLacks'
import { readQuestGuide } from '../quests/questGuideData'
import { readShipped, shippedDay, type ShippedRead } from './shippedRead'
import { WikiKeyLine } from './WikiKeyLine'
import { PAGE_EXTRAS } from './useGapsData'
import { useOwnCharacterNames } from './useOwnCharacters'

/** The page writers' merge for a row, from GapsView (its context: catalog, journal, the player's names). */
export type QuestCopyFn = (row: GapRow, read: QuestAnswer) => QuestCopy
export const QuestCopyContext = createContext<QuestCopyFn | null>(null)

/** The merge every quest Copy under it uses: the tab's page context, the player's names as Soandso. */
export function QuestCopyScope({ extras, children }: { extras: RowFactContext; children: ReactNode }): JSX.Element {
  const players = useOwnCharacterNames()
  const merge = useCallback<QuestCopyFn>(
    (row, read) => {
      if (read.state === 'read') return questRowLiveCopy(row, read.live, { ...extras, players })
      const c = { zoneName: extras.zoneName, mobPage: extras.mobPage, journal: questRowJournal(row, extras), players }
      return questShippedCopy(row, { page: read.shipped?.page, guide: read.guide, entry: catalogEntry(row.name, read.shipped?.page) }, c)
    },
    [extras, players]
  )
  return <QuestCopyContext.Provider value={merge}>{children}</QuestCopyContext.Provider>
}

type QuestCopy = QuestLiveCopy | QuestShippedCopy
/** The wiki's answer (null: it could not be read), or the app's own data with the page text it ships. */
type QuestAnswer = { state: 'read'; live: LiveQuestPage | null } | (ShippedRead & { guide?: string })
/** What the dialog is showing: still reading, or the answer. */
export type QuestRead = { state: 'reading' } | QuestAnswer

/** The catalog's own entry of the page: never one a Copy click noted, which holds a title and no facts. */
const catalogEntry = (name: string, page: string | undefined): QuestCatalogEntry | undefined => PAGE_EXTRAS.questEntry?.(name) ?? (page === undefined ? undefined : PAGE_EXTRAS.questEntry?.(page))

/** The app's own answer: the title list, and the page's text when the app ships it. */
async function shippedQuest(miss: KeyMiss, row: GapRow, title: string): Promise<QuestAnswer> {
  const read = await readShipped(miss, 'quest', title)
  const entry = catalogEntry(row.name, read.shipped?.page)
  const page = entry?.page ?? read.shipped?.page
  // The row learns the page exists, as a live read tells it.
  if (page !== undefined) noteQuestPage(row.name, page)
  const guide = entry === undefined ? undefined : await readQuestGuide(entry.page)
  return { ...read, ...(guide === undefined ? {} : { guide: guide.text }) }
}

/** The one read, on the click: the row's page title, or the title a new page would take. */
export function readQuestPage(row: GapRow, onRead: (r: QuestRead) => void): void {
  onRead({ state: 'reading' })
  const title = row.page ?? questPageTitle(row.name)
  window.eq
    .gapQuestPage(title)
    .then(async (live) => {
      if (live !== null && 'notAsked' in live) {
        onRead(await shippedQuest(live.notAsked, row, title))
        return
      }
      if (live !== null && live.text.trim() !== '') noteQuestPage(row.name, live.title)
      onRead({ state: 'read', live })
    })
    .catch(() => onRead({ state: 'read', live: null }))
}

const LEAD: Record<QuestCopy['kind'], (c: QuestCopy, day: string) => string> = {
  merged: (c) => {
    if (c.changes.length === 0) return 'The wiki page already has everything your log saw.'
    return 'replaced' in c ? 'The wiki page, with your edits and what your log adds (green).' : 'The wiki page, plus what your log adds (green). Nothing removed.'
  },
  draft: () => 'The wiki has no page yet: a new page from your log.',
  offline: () => "Couldn't read the wiki: the copy from your log alone.",
  lacks: (c, day) =>
    c.text === ''
      ? `The app's copy of this page, from ${day}, already has everything your log saw.`
      : `What the app's copy of this page, from ${day}, lacks: the lines to add, not the whole page. Look at the page first: someone may have added them since.`,
  logOnly: (_c, day) => `The wiki has this page (as of ${day}), but the app does not hold its whole text. This is a page from your log alone: take lines from it, never paste it over the wiki's page.`,
  unlisted: (_c, day) => (day === '' ? "The wiki was not read, and the app's own wiki data could not be opened: a page from your log alone. Check the wiki first." : `No page on the wiki as of ${day}: a new page from your log. Check the wiki first: someone may have made it since.`)
}

const isAdded = (copy: QuestCopy, i: number): boolean => 'added' in copy && copy.added[i]

function PageText({ copy }: { copy: QuestCopy }): JSX.Element {
  return (
    <Box component="pre" data-testid="quest-copy-text" sx={{ m: 0, p: 1, maxHeight: '50vh', overflow: 'auto', fontSize: 12, bgcolor: 'background.default', borderRadius: 1 }}>
      {copy.text.split('\n').map((line, i) => (
        <Box
          key={i}
          component="span"
          data-added={isAdded(copy, i) ? 'true' : undefined}
          sx={{ display: 'block', minHeight: '1.2em', whiteSpace: 'pre-wrap', ...(isAdded(copy, i) ? { bgcolor: goodBadTint('good', 'rgb(76, 175, 80)', 22) } : {}) }}
        >
          {/* An empty line holds a no-break space so it reads (and selects) as the blank line the page has. */}
          {line === '' ? ' ' : line}
        </Box>
      ))}
    </Box>
  )
}

/** The day the app's data stands for: the page's text, or for no page and no text the title list. */
function dayOf(read: QuestRead, copy: QuestCopy): string {
  if (read.state !== 'shipped' || read.shipped === null) return ''
  return shippedDay(copy.kind === 'lacks' ? read.shipped.dataAt : read.shipped.titlesAt)
}

function Summary({ copy, read }: { copy: QuestCopy; read: QuestRead }): JSX.Element {
  return (
    <Stack spacing={0.5} sx={{ mb: 1 }}>
      <Typography variant="body2" data-testid="quest-copy-lead">
        {LEAD[copy.kind](copy, dayOf(read, copy))}
      </Typography>
      {read.state === 'shipped' && <WikiKeyLine miss={read.miss} />}
      {copy.changes.map((c) => (
        <Typography key={c} variant="caption" sx={{ color: 'success.main' }} data-testid="quest-copy-change">
          + {c}
        </Typography>
      ))}
      {copy.notes.map((n) => (
        <Typography key={n} variant="caption" sx={{ color: 'warning.main' }} data-testid="quest-copy-note">
          Check: {n}
        </Typography>
      ))}
    </Stack>
  )
}

/** The copies made against a page that is there: edited, not made. */
const THERE: ReadonlySet<QuestCopy['kind']> = new Set<QuestCopy['kind']>(['merged', 'lacks', 'logOnly'])

/** The answer against the row's log; undefined while the read is out. */
function useQuestCopy(row: GapRow, read: QuestRead, offline: () => string): QuestCopy | undefined {
  const merge = useContext(QuestCopyContext)
  // Merged once per answer, not on every render (the Copied flag re-renders it).
  return useMemo<QuestCopy | undefined>(
    () => {
      if (read.state === 'reading') return undefined
      const made: QuestCopy = merge !== null ? merge(row, read) : { kind: 'offline', title: row.name, text: offline(), added: [], changes: [], notes: [] }
      // The player's own corrections, written into what is shown and copied (shared/gapEdits.ts); the merge of a
      // live page has written them itself, and marked them.
      return made.kind === 'merged' ? made : { ...made, text: applyEditText(made.text, row, made.kind === 'lacks') }
    },
    [read, merge, row, offline]
  )
}

export function QuestCopyDialog({ row, read, offline, onClose }: { row: GapRow; read: QuestRead; offline: () => string; onClose: () => void }): JSX.Element {
  const [copied, setCopied] = useState(false)
  const copy = useQuestCopy(row, read, offline)
  const text = copy?.text ?? ''
  const exists = copy !== undefined && THERE.has(copy.kind)
  const title = copy?.title ?? row.page ?? questPageTitle(row.name)
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth data-testid="quest-copy-dialog" onClick={(e) => e.stopPropagation()}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {copy === undefined ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <CircularProgress size={16} />
            <Typography variant="body2">Reading the wiki page…</Typography>
          </Stack>
        ) : (
          <>
            <Summary copy={copy} read={read} />
            {copy.text !== '' && <PageText copy={copy} />}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button href={exists ? wikiEditUrl(title) : wikiCreateUrl(title)} target="_blank" rel="noreferrer" disabled={copy === undefined}>
          {exists ? 'Edit page' : 'Create page'}
        </Button>
        <Button
          variant="contained"
          disabled={text === ''}
          data-testid="quest-copy-copy"
          onClick={() => {
            if (text !== '') void copyText(text).then(setCopied)
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

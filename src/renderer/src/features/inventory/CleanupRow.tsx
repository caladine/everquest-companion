// inventory/CleanupRow.tsx — ONE ROW OF CLEANUP (fork #59): the item, what to do, a few words why, then Copy, Keep and
// Done. A press opens the proof: every question asked of the item and its answer.

import type { JSX } from 'react'
import { Box, IconButton, Typography } from '@mui/material'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import BookmarkIcon from '@mui/icons-material/Bookmark'
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder'
import CallMergeIcon from '@mui/icons-material/CallMerge'
import CheckIcon from '@mui/icons-material/Check'
import CheckroomIcon from '@mui/icons-material/Checkroom'
import CollectionsBookmarkOutlinedIcon from '@mui/icons-material/CollectionsBookmarkOutlined'
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined'
import DiamondOutlinedIcon from '@mui/icons-material/DiamondOutlined'
import DriveFileMoveOutlinedIcon from '@mui/icons-material/DriveFileMoveOutlined'
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined'
import { proofOf, type ProofLine, type ProofMark } from '@shared/cleanup/proof'
import type { CleanAct } from '@shared/cleanup/reasons'
import type { CleanRow } from '@shared/cleanup/rows'
import { actWords } from '@shared/cleanup/view'
import { ItemIcon } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { Tooltip } from '../../lib/Tooltip'
import { CopyButton } from '../combat/CopyButton'
import { placeName } from './heldItems'

const ACTS: Readonly<Record<CleanAct, { icon: typeof CheckIcon; color: string }>> = {
  sell: { icon: PaidOutlinedIcon, color: 'success.main' },
  wear: { icon: CheckroomIcon, color: 'success.main' },
  either: { icon: DeleteOutlineOutlinedIcon, color: 'error.main' },
  destroy: { icon: DeleteOutlineOutlinedIcon, color: 'error.main' },
  collect: { icon: CollectionsBookmarkOutlinedIcon, color: 'info.main' },
  combine: { icon: CallMergeIcon, color: 'info.main' },
  move: { icon: DriveFileMoveOutlinedIcon, color: 'info.main' },
  upgrade: { icon: ArrowUpwardIcon, color: 'info.main' },
  save: { icon: DiamondOutlinedIcon, color: 'info.main' },
  check: { icon: HelpOutlineOutlinedIcon, color: 'warning.main' },
  keep: { icon: BookmarkBorderIcon, color: 'text.secondary' }
}

/** `className`: a chip places its icon by the class it hands it. */
export function ActIcon({ act, className }: { act: CleanAct; className?: string }): JSX.Element {
  const Icon = ACTS[act].icon
  return <Icon fontSize="inherit" className={className} />
}

/** The row's columns, the header's too: the item, what to do, why, and the three buttons. */
export const CLEAN_GRID = { display: 'grid', gridTemplateColumns: 'minmax(150px, 5fr) 148px minmax(110px, 6fr) 108px', columnGap: 1, alignItems: 'center' } as const

export interface RowTools {
  kept: (r: CleanRow) => boolean
  done: (r: CleanRow) => boolean
  onKeep: (r: CleanRow) => void
  onDone: (r: CleanRow) => void
  /** why the buttons are greyed (no character yet) */
  blocked: string | null
  open: ReadonlySet<string>
  onOpen: (id: string) => void
  /** "always keep" settings are on, so the proof answers for them */
  rules: boolean
}

function Act({ row }: { row: CleanRow }): JSX.Element {
  return (
    <Typography variant="body2" component="span" data-testid="cleanup-act" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: ACTS[row.act].color, fontWeight: 600 }}>
      <ActIcon act={row.act} />
      {actWords(row)}
    </Typography>
  )
}

function Press({ label, on, onClick, blocked, testId, children }: { label: string; on: boolean; onClick: () => void; blocked: string | null; testId: string; children: JSX.Element }): JSX.Element {
  return (
    <Tooltip title={blocked ?? label}>
      {/* a disabled button gives no hover, so the span holds it */}
      <span>
        <IconButton size="small" aria-label={label} aria-pressed={on} disabled={blocked !== null} onClick={onClick} data-testid={testId} color={on ? 'primary' : 'default'}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  )
}

function Buttons({ row, tools }: { row: CleanRow; tools: RowTools }): JSX.Element {
  const kept = tools.kept(row)
  const done = tools.done(row)
  // a use is no job to do, and an item that is not held has none
  const job = row.held && (row.group !== 'use' || done)
  return (
    <Box onClick={(e) => e.stopPropagation()} sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 36px)', justifyItems: 'center', '& svg': { fontSize: 18 } }}>
      <CopyButton getText={() => row.base.replace(/ \((?:Exaltation|Ornamentation)\)$/, '')} title="Copy the name, for the game's Find Item" />
      <Press label={kept ? 'Kept. Press to judge it again' : 'Keep it, at every +N'} on={kept} onClick={() => tools.onKeep(row)} blocked={tools.blocked} testId="cleanup-keep">
        {kept ? <BookmarkIcon /> : <BookmarkBorderIcon />}
      </Press>
      {job && (
        <Press label={done ? 'Put it back on the list' : 'Done, until your next export'} on={done} onClick={() => tools.onDone(row)} blocked={tools.blocked} testId="cleanup-done">
          <CheckIcon />
        </Press>
      )}
    </Box>
  )
}

const MARK: Readonly<Record<ProofMark, { sign: string; says: string; color: string }>> = {
  clear: { sign: '✓', says: 'Clear', color: 'success.main' },
  ask: { sign: '?', says: 'Not certain', color: 'warning.main' },
  use: { sign: '!', says: 'A use', color: 'info.main' },
  none: { sign: '-', says: 'None', color: 'text.secondary' },
  info: { sign: '', says: '', color: 'text.secondary' }
}

function ProofRow({ line }: { line: ProofLine }): JSX.Element {
  const m = MARK[line.mark]
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '120px 20px minmax(0, 1fr)', columnGap: 1 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {line.q}
      </Typography>
      <Typography variant="body2" aria-label={m.says} sx={{ color: m.color, fontWeight: 700 }}>
        {m.sign}
      </Typography>
      <Box>
        {line.a.map((a) => (
          <Typography key={a} variant="body2">
            {a}
          </Typography>
        ))}
      </Box>
    </Box>
  )
}

/** Where it is when the list shows more than one place, and that it is not held at all. */
function beforeWhy(row: CleanRow, mixed: boolean): string {
  if (!row.held) return 'Not held. '
  const other = [...row.lanes.keys()].filter((l) => l !== 'bags')
  return mixed && other.length > 0 ? `${other.map(placeName).join(', ')}. ` : ''
}

export function CleanupRow({ row, tools, mixed }: { row: CleanRow; tools: RowTools; mixed: boolean }): JSX.Element {
  const open = tools.open.has(row.id)
  const why = `${beforeWhy(row, mixed)}${row.why}`
  const press = (): void => tools.onOpen(row.id)
  const more = row.levels ?? (row.count > 1 ? `x${String(row.count)}` : '')
  return (
    <Box data-testid="cleanup-row" data-item={row.name} data-group={row.group} data-act={row.act} sx={{ borderBottom: 1, borderColor: 'divider', ...(open ? { bgcolor: 'action.hover' } : {}) }}>
      <Box onClick={press} sx={{ ...CLEAN_GRID, minHeight: 34, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}>
        <Box
          role="button"
          tabIndex={0}
          aria-expanded={open}
          aria-label={`${row.name}: why`}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            press()
          }}
          sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}
        >
          <ItemIcon name={row.item} />
          <KnownItemTooltip name={row.item} clickThrough>
            <Typography variant="body2" component="span" sx={{ fontWeight: 600 }}>
              {row.name}
            </Typography>
          </KnownItemTooltip>
          {more !== '' && (
            <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
              {more}
            </Typography>
          )}
        </Box>
        <Act row={row} />
        <Typography variant="body2" data-testid="cleanup-why" sx={{ color: 'text.secondary', py: 0.25 }}>
          {why}
        </Typography>
        <Buttons row={row} tools={tools} />
      </Box>
      {open && (
        <Box data-testid="cleanup-proof" sx={{ display: 'grid', rowGap: 0.25, pl: 4, pr: 1, pb: 1 }}>
          {proofOf(row, { place: placeName, rules: tools.rules }).map((l) => (
            <ProofRow key={l.q} line={l} />
          ))}
        </Box>
      )}
    </Box>
  )
}

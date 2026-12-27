// inventory/CleanupGroups.tsx — CLEANUP'S LISTS (fork #59): Safe to get rid of, Free space, Check first under its reasons,
// Has a use, Done; or, while something is typed, what the search finds. The rules are shared/cleanup.

import { type JSX, type ReactNode, useState } from 'react'
import { Box, Button, Typography } from '@mui/material'
import type { CheckHeading, CleanGroup } from '@shared/cleanup/reasons'
import { GROUP_LABEL } from '@shared/cleanup/reasons'
import type { CleanRow } from '@shared/cleanup/rows'
import { sortClean, type CleanCol, type CleanPlace, type CleanView } from '@shared/cleanup/view'
import { ShowAllButton } from '../../components/ShowAllButton'
import { FoldToggle } from '../../lib/FoldToggle'
import { SortLabel } from '../../lib/SortHeadCell'
import type { ColumnSortState } from '../../lib/useTableSort'
import { CLEAN_GRID, CleanupRow, type RowTools } from './CleanupRow'

const SAFE_ROWS = 30
const ROWS = 12

export interface ListTools {
  row: RowTools
  sort: ColumnSortState<CleanCol>
  /** more than one place is listed, so a row says where it is */
  mixed: boolean
}

const HEADS: readonly { col: CleanCol; label: string }[] = [
  { col: 'act', label: 'What to do' },
  { col: 'why', label: 'Why' }
]

/** A list's name and its columns. */
function Head({ sort, children }: { sort: ColumnSortState<CleanCol> | null; children: ReactNode }): JSX.Element {
  return (
    <Box sx={{ ...CLEAN_GRID, borderBottom: 1, borderColor: 'divider', minHeight: 32 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        {children}
        {sort !== null && (
          <Typography variant="caption" component="span" sx={{ color: 'text.secondary', ml: 'auto' }}>
            <SortLabel col="name" state={sort} testid="cleanup-sort-name">
              Item
            </SortLabel>
          </Typography>
        )}
      </Box>
      {sort !== null &&
        HEADS.map((h) => (
          <Typography key={h.col} variant="caption" component="span" sx={{ color: 'text.secondary' }}>
            <SortLabel col={h.col} state={sort} testid={`cleanup-sort-${h.col}`}>
              {h.label}
            </SortLabel>
          </Typography>
        ))}
    </Box>
  )
}

/** The rows, the first ones until the rest are asked for. */
function Rows({ rows, tools, cap, id }: { rows: readonly CleanRow[]; tools: ListTools; cap: number; id: string }): JSX.Element {
  const [all, setAll] = useState(false)
  const list = sortClean(rows, tools.sort.sort)
  return (
    <>
      {(all ? list : list.slice(0, cap)).map((r) => (
        <CleanupRow key={r.id} row={r} tools={tools.row} mixed={tools.mixed} />
      ))}
      <ShowAllButton all={all} total={rows.length} cap={cap} noun="items" less="Show fewer" onToggle={() => setAll(!all)} testId={`cleanup-all-${id}`} />
    </>
  )
}

interface GroupProps {
  id: CleanGroup | 'done'
  label: string
  count: number
  children: ReactNode
  open: boolean
  sort: ColumnSortState<CleanCol> | null
}

function Group({ id, label, count, children, open: first, sort }: GroupProps): JSX.Element | null {
  const [open, setOpen] = useState(first)
  if (count === 0) return null
  return (
    <Box data-testid={`cleanup-group-${id}`} data-count={count}>
      <Head sort={open ? sort : null}>
        <Box sx={{ '& .MuiTypography-root': { fontWeight: 700, fontSize: 15 } }}>
          <FoldToggle strong label={`${label} (${String(count)})`} open={open} onToggle={() => setOpen(!open)} testId={`cleanup-fold-${id}`} />
        </Box>
      </Head>
      {open && children}
    </Box>
  )
}

function CheckReason({ id, label, rows, tools, onLevels }: { id: CheckHeading; label: string; rows: readonly CleanRow[]; tools: ListTools; onLevels: () => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <Box sx={{ pl: 2 }} data-testid={`cleanup-check-${id}`} data-count={rows.length}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 32, borderBottom: 1, borderColor: 'divider' }}>
        <FoldToggle strong label={`${label} (${String(rows.length)})`} open={open} onToggle={() => setOpen(!open)} testId={`cleanup-check-fold-${id}`} />
        {id === 'level' && (
          <Button size="small" variant="text" onClick={onLevels} data-testid="cleanup-set-levels" sx={{ textTransform: 'none', py: 0 }}>
            Set levels
          </Button>
        )}
      </Box>
      {open && <Rows rows={rows} tools={tools} cap={ROWS} id={id} />}
    </Box>
  )
}

/** What Safe asks of the player, once, over its rows. */
function SafeNote({ rows }: { rows: readonly CleanRow[] }): JSX.Element {
  const words = rows.some((r) => r.act === 'either') ? 'You do it in game. Sell or destroy: no price is known, so try a merchant first.' : 'You do it in game.'
  return (
    <Typography variant="caption" component="p" sx={{ color: 'text.secondary', py: 0.5 }}>
      {words}
    </Typography>
  )
}

const WHERE: Readonly<Record<CleanPlace, string>> = { bags: 'in your bags', bank: 'in your bank', hoard: "in your Dragon's Hoard", depot: 'in your depot', all: 'in all you hold' }
export const whereWords = (p: CleanPlace): string => WHERE[p]

export function CleanupGroups({ view, place, tools, onLevels }: { view: CleanView; place: CleanPlace; tools: ListTools; onLevels: () => void }): JSX.Element {
  const { safe, free, check, use } = view.groups
  const total = safe.length + free.length + check.length + use.length + view.done.length
  if (total === 0) {
    return (
      <Typography variant="body2" data-testid="cleanup-empty" sx={{ color: 'text.secondary' }}>
        {`Nothing is listed ${whereWords(place)}. Pick another place above, or open it in game and export again.`}
      </Typography>
    )
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Group id="safe" label={GROUP_LABEL.safe} count={safe.length} open sort={tools.sort}>
        <SafeNote rows={safe} />
        <Rows rows={safe} tools={tools} cap={SAFE_ROWS} id="safe" />
      </Group>
      <Group id="free" label={GROUP_LABEL.free} count={free.length} open sort={tools.sort}>
        <Rows rows={free} tools={tools} cap={ROWS} id="free" />
      </Group>
      <Group id="check" label={GROUP_LABEL.check} count={check.length} open sort={null}>
        {view.checks.map((h) => (
          <CheckReason key={h.id} id={h.id} label={h.label} rows={h.rows} tools={tools} onLevels={onLevels} />
        ))}
      </Group>
      <Group id="use" label={GROUP_LABEL.use} count={use.length} open={false} sort={tools.sort}>
        <Rows rows={use} tools={tools} cap={ROWS} id="use" />
      </Group>
      <Group id="done" label="Done" count={view.done.length} open={false} sort={tools.sort}>
        <Rows rows={view.done} tools={tools} cap={ROWS} id="done" />
      </Group>
    </Box>
  )
}

export function CleanupFound({ rows, loading, tools }: { rows: readonly CleanRow[]; loading: boolean; tools: ListTools }): JSX.Element {
  const words = `${String(rows.length)} ${rows.length === 1 ? 'match' : 'matches'}${loading ? ', still looking…' : ''}`
  return (
    <Box data-testid="cleanup-found" data-count={rows.length}>
      <Head sort={rows.length > 0 ? tools.sort : null}>
        <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 15 }}>
          {words}
        </Typography>
      </Head>
      <Rows rows={rows} tools={tools} cap={ROWS} id="found" />
    </Box>
  )
}

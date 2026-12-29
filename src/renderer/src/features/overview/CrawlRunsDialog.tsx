// CrawlRunsDialog — your finished Dungeon Crawls, behind the Overview's crawl line: the last one's summary, then every run
// or, under "Best for motes", the zones and tiers compared (owner, 2026-12-04 the runs; 2026-12-29 the other two).

import { useMemo, type JSX, type ReactNode } from 'react'
import { Box, Dialog, DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { CRAWL_RUN_SORT_KEYS, crawlDuration, crawlRunRows, lastCrawl, sortCrawlRunRows, type CrawlRun, type CrawlRunRow, type CrawlRunSortKey } from '@shared/crawlKills'
import { namesUpNumbersDown, TABLE_SORT_KEYS } from '@shared/tableSort'
import { ViewToggle } from '../../components/ViewToggle'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { Tooltip } from '../../lib/Tooltip'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { useBoolPref } from '../combat/useCombatPrefs'
import { CrawlLastRun, crawlFinished, GainLines } from './CrawlLastRun'
import { CrawlMotesTable } from './CrawlMotesTable'

const SORT: ColumnSortSpec<CrawlRunSortKey> = {
  keys: CRAWL_RUN_SORT_KEYS,
  initial: null,
  natural: namesUpNumbersDown<CrawlRunSortKey>(['zone', 'tier'])
}

const HEADS: readonly (readonly [CrawlRunSortKey, string, boolean])[] = [
  ['zone', 'Zone', false],
  ['tier', 'Tier', false],
  ['instance', 'Instance', true],
  ['kills', 'Kills', true],
  ['motes', 'Motes', true],
  ['durationMs', 'Time', true],
  ['doneTs', 'Finished', true]
]

/** The run's motes; the hover has the rest of what it gave. */
function MotesCell({ r }: { r: CrawlRunRow }): JSX.Element {
  if (r.gains === null) return <span title="The log does not settle what this run gave.">-</span>
  return (
    <Tooltip title={<GainLines gains={r.gains} />} placement="left">
      <span>{String(r.motes)}</span>
    </Tooltip>
  )
}

function RunsTable({ rows }: { rows: readonly CrawlRunRow[] }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.crawlRuns, SORT)
  const sorted = useMemo(() => sortCrawlRunRows(rows, sort.sort), [rows, sort.sort])
  return (
    <Table size="small" data-testid="crawl-runs-table">
      <TableHead>
        <TableRow>
          {HEADS.map(([col, label, right]) => (
            <SortHeadCell key={col} col={col} state={sort} align={right ? 'right' : undefined} testid={`crawl-runs-sort-${col}`}>
              {label}
            </SortHeadCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {sorted.map((r) => (
          <TableRow key={r.key} data-testid="crawl-runs-row">
            <TableCell>{r.zone}</TableCell>
            <TableCell>{r.tier}</TableCell>
            <TableCell align="right">{r.instance ?? '-'}</TableCell>
            <TableCell align="right">{r.needed === null ? String(r.kills) : `${String(r.kills)} / ${String(r.needed)}`}</TableCell>
            <TableCell align="right">
              <MotesCell r={r} />
            </TableCell>
            <TableCell align="right" sx={r.best ? { fontWeight: 700 } : undefined} data-testid={r.best ? 'crawl-runs-best' : undefined}>
              {r.best ? `${crawlDuration(r.durationMs)} (best)` : crawlDuration(r.durationMs)}
            </TableCell>
            <TableCell align="right">{crawlFinished(r.doneTs)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Finished({ runs }: { runs: readonly CrawlRun[] }): JSX.Element {
  const rows = useMemo(() => crawlRunRows(runs), [runs])
  const last = useMemo(() => lastCrawl(runs), [runs])
  const [byMotes, setByMotes] = useBoolPref('eq.overview.crawlRuns.byMotes', false)
  if (last?.doneTs === undefined) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        No finished crawl yet.
      </Typography>
    )
  }
  return (
    <>
      <CrawlLastRun run={{ ...last, doneTs: last.doneTs }} />
      <Box sx={{ mb: 1 }}>
        <ViewToggle
          label="Finished crawls"
          value={byMotes ? 'motes' : 'runs'}
          onChange={(v) => setByMotes(v === 'motes')}
          options={[
            { value: 'runs', label: 'All runs', testId: 'crawl-view-runs' },
            { value: 'motes', label: 'Best for motes', testId: 'crawl-view-motes' }
          ]}
        />
      </Box>
      {byMotes ? <CrawlMotesTable runs={runs} /> : <RunsTable rows={rows} />}
    </>
  )
}

/** `children` stand under the runs (the dev marks). */
export function CrawlRunsDialog({ runs, open, onClose, children }: { runs: readonly CrawlRun[]; open: boolean; onClose: () => void; children?: ReactNode }): JSX.Element {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Dungeon Crawl runs</DialogTitle>
      <DialogContent dividers>
        <Finished runs={runs} />
        {children}
      </DialogContent>
    </Dialog>
  )
}

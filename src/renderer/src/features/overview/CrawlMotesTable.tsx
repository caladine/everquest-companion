// CrawlMotesTable — the Crawl runs dialog's "Best for motes": your own finished crawls by zone and tier, with the motes
// and fragments a run and an hour gave (owner, 2026-12-29: which dungeon to run next). The sums, what is left out and why
// are shared/crawlMotes.ts; this file draws.

import { useMemo, type JSX } from 'react'
import { Box, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import { crawlDuration, type CrawlRun } from '@shared/crawlKills'
import { CRAWL_PLACE_SORT_KEYS, crawlPlaces, sortCrawlPlaces, type CrawlPlaceRow, type CrawlPlaceSortKey } from '@shared/crawlMotes'
import { namesUpNumbersDown, TABLE_SORT_KEYS } from '@shared/tableSort'
import { FilterChip } from '../../components/FilterChip'
import { HiddenByFiltersNote } from '../../components/HiddenByFiltersNote'
import type { FitColumn } from '../../lib/columnFit'
import { TABLE_WIDTH_KEYS } from '../../lib/columnResize'
import { FitColGroup, fitTableSx } from '../../lib/FitColGroup'
import { formatPerHour } from '../../lib/formatRate'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnFit } from '../../lib/useColumnFit'
import { ColumnResizeScope, useColumnWidths } from '../../lib/useColumnResize'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { useBoolPref, useRawPref } from '../combat/useCombatPrefs'

const BY_RATE = { key: 'motesPerHour', dir: 'desc' } as const
const SORT: ColumnSortSpec<CrawlPlaceSortKey> = { keys: CRAWL_PLACE_SORT_KEYS, initial: BY_RATE, natural: namesUpNumbersDown<CrawlPlaceSortKey>(['zone', 'tier', 'grade']) }

const LABEL: Record<CrawlPlaceSortKey, string> = {
  zone: 'Zone',
  tier: 'Tier',
  runs: 'Runs',
  motes: 'Motes/run',
  motesPerHour: 'Motes/hr',
  grade: 'Grade',
  fragments: 'Frags/run',
  fragmentsPerHour: 'Frags/hr',
  durationMs: 'Average time'
}

const isName = (c: CrawlPlaceSortKey): boolean => c === 'zone' || c === 'tier' || c === 'grade'
const one = (n: number | null): string => (n === null ? '-' : n.toFixed(1))

function cell(r: CrawlPlaceRow, c: CrawlPlaceSortKey): string {
  switch (c) {
    case 'zone':
      return r.zone
    case 'tier':
      return r.tier
    case 'runs':
      return String(r.runs)
    case 'motes':
      return one(r.motes)
    case 'motesPerHour':
      return formatPerHour(r.motesPerHour)
    case 'grade':
      return r.grade ?? '-'
    case 'fragments':
      return one(r.fragments)
    case 'fragmentsPerHour':
      return r.fragmentsPerHour === null ? '-' : formatPerHour(r.fragmentsPerHour)
    case 'durationMs':
      return crawlDuration(r.durationMs)
  }
}

const FIT: readonly FitColumn<CrawlPlaceRow>[] = CRAWL_PLACE_SORT_KEYS.map((c) => ({
  id: c,
  label: LABEL[c],
  kind: c === 'zone' ? 'name' : c === 'tier' || c === 'grade' ? 'place' : 'number',
  sortable: true,
  cell: (r: CrawlPlaceRow) => cell(r, c)
}))

const FEW = 'Fewer than 3 finished runs here, so it is listed after the others.'

function PlaceRow({ r }: { r: CrawlPlaceRow }): JSX.Element {
  return (
    <TableRow data-testid="crawl-motes-row" data-few={r.few} title={r.few ? FEW : undefined}>
      {CRAWL_PLACE_SORT_KEYS.map((c) => (
        <TableCell key={c} align={isName(c) ? 'left' : 'right'} sx={r.few ? { color: 'text.secondary' } : undefined}>
          {cell(r, c)}
        </TableCell>
      ))}
    </TableRow>
  )
}

function PlacesTable({ rows }: { rows: readonly CrawlPlaceRow[] }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.crawlPlaces, SORT)
  const sorted = useMemo(() => sortCrawlPlaces(rows, sort.sort ?? BY_RATE), [rows, sort.sort])
  const widths = useColumnWidths(TABLE_WIDTH_KEYS.crawlPlaces)
  const fit = useColumnFit(FIT, rows, undefined, widths)
  return (
    <Box sx={{ overflow: 'auto' }}>
      <ColumnResizeScope widths={widths} cols={FIT} ids={CRAWL_PLACE_SORT_KEYS} flex="zone" fit={fit} testId="crawl-motes">
        <Table ref={widths.tableRef} size="small" data-testid="crawl-motes-table" sx={fitTableSx(fit)}>
          <FitColGroup ids={CRAWL_PLACE_SORT_KEYS} fit={fit} flex="zone" />
          <TableHead>
            <TableRow>
              {CRAWL_PLACE_SORT_KEYS.map((c) => (
                <SortHeadCell key={c} col={c} state={sort} align={isName(c) ? 'left' : 'right'} testid={`crawl-motes-sort-${c}`}>
                  {LABEL[c]}
                </SortHeadCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((r) => (
              <PlaceRow key={r.key} r={r} />
            ))}
          </TableBody>
        </Table>
      </ColumnResizeScope>
    </Box>
  )
}

export function CrawlMotesTable({ runs }: { runs: readonly CrawlRun[] }): JSX.Element {
  const [withOlder, setWithOlder] = useBoolPref('eq.overview.crawlMotes.older', false)
  const [picked, setPicked] = useRawPref('eq.overview.crawlMotes.grade')
  const grades = useMemo(() => crawlPlaces(runs, { withOlder }).grades, [runs, withOlder])
  // A remembered grade these runs do not have counts nothing: all of them again.
  const grade = picked !== null && grades.includes(picked) ? picked : null
  const places = useMemo(() => crawlPlaces(runs, { withOlder, grade }), [runs, withOlder, grade])
  return (
    <>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        {grades.length > 1 && (
          <TextField select size="small" label="Grade" value={grade ?? ''} onChange={(e) => setPicked(e.target.value === '' ? null : e.target.value)} data-testid="crawl-motes-grade" sx={{ minWidth: 140 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">All grades</MenuItem>
            {grades.map((g) => (
              <MenuItem key={g} value={g}>
                {g}
              </MenuItem>
            ))}
          </TextField>
        )}
        {places.older > 0 && (
          <FilterChip
            label="Runs before Nov 10, 2026"
            count={places.older}
            on={withOlder}
            onChange={setWithOlder}
            title="That patch moved the reward chest from motes to fragments."
            testId="crawl-motes-older"
          />
        )}
        <HiddenByFiltersNote count={withOlder ? 0 : places.older} reason="runs before the Nov 10 patch" onShow={() => setWithOlder(true)} testId="crawl-motes-hidden" />
        {places.unknown > 0 && (
          <Typography variant="caption" data-testid="crawl-motes-unknown" sx={{ color: 'text.secondary' }}>
            {`${String(places.unknown)} not counted: motes unknown`}
          </Typography>
        )}
      </Stack>
      {places.rows.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          No finished crawl to compare yet.
        </Typography>
      ) : (
        <PlacesTable rows={places.rows} />
      )}
    </>
  )
}

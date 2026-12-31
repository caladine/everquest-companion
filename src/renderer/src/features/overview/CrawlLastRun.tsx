// CrawlLastRun — what the crawl you just finished gave you (owner, 2026-12-29), at the top of the Crawl runs dialog; and
// the same figures as lines, for the hover of a past run and of the finished crawl's strip. What belongs to a run is the
// engine's (crawl_gains.rs); the words and sums are shared/crawlGains.ts.

import type { JSX } from 'react'
import { Box, Paper, Stack, Typography } from '@mui/material'
import { fragmentGrades, gainRows, gainedFragments, gainedMotes, gainedXp, keptNames, moteGrades, type CrawlGains } from '@shared/crawlGains'
import { crawlDuration, crawlTitle, type CrawlRun } from '@shared/crawlKills'
import { formatDateTime } from '../../lib/formatDate'
import { Tooltip } from '../../lib/Tooltip'
import { coinText } from '../leveling/rangeStatsRows'

/** A finished run's day and time, short: `Nov 29, 8:26 PM`. */
export const crawlFinished = (ts: number): string => formatDateTime(ts, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The gains as lines in a hover. */
export function GainLines({ gains }: { gains: CrawlGains }): JSX.Element {
  return (
    <Box data-testid="crawl-gains" sx={{ mt: 0.5 }}>
      {gainRows(gains, coinText).map((r) => (
        <Typography key={r.label} variant="caption" component="div">
          {`${r.label}: ${r.value}`}
        </Typography>
      ))}
    </Box>
  )
}

interface Figure {
  label: string
  value: string
  /** what stands dimmed after it */
  sub?: string
  hover?: string
}

function figures(g: CrawlGains): Figure[] {
  return [
    { label: 'Motes', value: gainedMotes(g).toLocaleString(), sub: moteGrades(g) },
    { label: 'Fragments', value: gainedFragments(g).toLocaleString(), sub: fragmentGrades(g) },
    { label: 'Coin', value: coinText(g.copper), hover: 'Corpse coin and loot sold as it dropped. Loot you kept is not priced.' },
    { label: 'Kill XP', value: gainedXp(g), hover: "The log prints no amount for the crawl's own reward XP." },
    { label: 'AA points', value: String(g.aa) },
    { label: 'Loot', value: `${g.kept.toLocaleString()} kept`, sub: `${g.sold.toLocaleString()} sold`, hover: keptNames(g) },
    { label: 'Deaths', value: String(g.deaths) }
  ]
}

function FigureCell({ f }: { f: Figure }): JSX.Element {
  const cell = (
    <Box data-testid={`crawl-last-${f.label.toLowerCase().replace(' ', '-')}`}>
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
        {f.label}
      </Typography>
      <Typography variant="body2" component="div" sx={{ fontWeight: 600 }}>
        {f.value}
      </Typography>
      {f.sub !== undefined && f.sub !== '' && (
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
          {f.sub}
        </Typography>
      )}
    </Box>
  )
  return f.hover === undefined || f.hover === '' ? cell : <Tooltip title={f.hover}>{cell}</Tooltip>
}

export function CrawlLastRun({ run }: { run: CrawlRun & { doneTs: number } }): JSX.Element {
  const time: Figure = { label: 'Time', value: crawlDuration(run.doneTs - run.startTs) }
  return (
    <Paper variant="outlined" data-testid="crawl-last" sx={{ p: 1.5, mb: 1.5 }}>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        {`Last crawl: ${crawlTitle(run.zone)}, ${crawlFinished(run.doneTs)}`}
      </Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 1 }}>
        {[time, ...(run.gains === undefined ? [] : figures(run.gains))].map((f) => (
          <FigureCell key={f.label} f={f} />
        ))}
      </Stack>
      {run.gains === undefined && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          The log does not settle what this run gave.
        </Typography>
      )}
    </Paper>
  )
}

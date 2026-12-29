// CrawlStrip — the Dungeon Crawl line on the Overview's zone strip, and the past-runs dialog behind
// it (owner, 2026-12-04: "Build out a kill tracker for DC (Dungeon Crawls) that shows how many
// kills out of how many required. Make sure that GUARD KILLS count. (Pets of NPCs killed don't
// count)").
//
// Inside a crawl instance the strip says `Dungeon Crawl: 23 / 37 kills` with the zone and tier; the
// hover lists who made the kills, the NPC pets left out and what the needed count rests on. Outside
// one, a small "Crawl runs" button stays only once a crawl has been finished. Either opens the
// completed runs (CrawlRunsDialog.tsx). Inside, the line ends with the zone's rares slain this run
// (`Rares 3 of 4`, owner 2026-12-08: "which rare am I missing") and the hover lists them
// (shared/crawlRares.ts). All of it is shared/crawlKills.ts and crawlRares.ts; this file draws.
// For the three dev names only, the "Crawl hit 100%" mark and its Copy sit beside the line and the
// kept marks under the runs (CrawlMarkControls.tsx, shared/crawlMark.ts).
// A run still going carries its clock on the line; the hover says the zone and tier's best time, and
// the runs table marks each zone and tier's best (competitor plan W6, owner 2026-12-22).

import { useMemo, useState, type JSX } from 'react'
import { Box, Button, Typography } from '@mui/material'
import { Tooltip } from '../../lib/Tooltip'
import type { CrawlGains } from '@shared/crawlGains'
import { CRAWL_KILLS_MODULE, asCrawlKillsSnap, type CrawlStatus } from '@shared/crawlKills'
import { crawlRareNote, type CrawlRareTally } from '@shared/crawlRares'
import { useModule } from '../../lib/useModule'
import { useCrawlStatus } from '../../lib/useCrawlStatus'
import { useCrawlRares } from './useCrawlRares'
import { CrawlMarkButtons, CrawlMarkHistory, useCrawlMarks } from './CrawlMarkControls'
import { GainLines } from './CrawlLastRun'
import { CrawlRunsDialog } from './CrawlRunsDialog'

/** The zone's rares in the hover: each ticked once slain this run, with where its name came from. */
function RaresHover({ t }: { t: CrawlRareTally }): JSX.Element {
  return (
    <Box data-testid="crawl-strip-rares" sx={{ mt: 0.5 }}>
      <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
        {t.text}
      </Typography>
      {t.rows.map((r) => (
        <Typography key={r.key} variant="caption" component="div">
          {`${r.killed ? '✓' : '○'} ${r.name}: ${crawlRareNote(r)}`}
        </Typography>
      ))}
    </Box>
  )
}

function Hover({ s, rares, gains }: { s: CrawlStatus; rares: CrawlRareTally | null; gains: CrawlGains | undefined }): JSX.Element {
  return (
    <Box data-testid="crawl-strip-hover">
      <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
        {s.title}
      </Typography>
      {s.breakdown.map((r) => (
        <Typography key={r.label} variant="caption" component="div">
          {`${r.label}: ${String(r.n)}`}
        </Typography>
      ))}
      <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>
        {s.note}
      </Typography>
      {s.bestLine !== null && (
        <Typography variant="caption" component="div" data-testid="crawl-strip-best">
          {s.bestLine}
        </Typography>
      )}
      {s.done && gains !== undefined && <GainLines gains={gains} />}
      {rares !== null && rares.total > 0 && <RaresHover t={rares} />}
    </Box>
  )
}

/** The strip's Dungeon Crawl item: the live count inside an instance, else the runs button. */
export function CrawlStrip(): JSX.Element | null {
  const raw = useModule<unknown>(CRAWL_KILLS_MODULE)
  const snap = useMemo(() => asCrawlKillsSnap(raw), [raw])
  const status = useCrawlStatus(snap)
  const [open, setOpen] = useState(false)
  const inside = status?.inside === true
  const rares = useCrawlRares(inside ? snap.live : null)
  const marks = useCrawlMarks(inside ? snap.live : null)
  if (!inside && snap.runs.length === 0) return null
  return (
    <>
      {inside ? (
        <Tooltip title={<Hover s={status} rares={rares} gains={snap.live?.gains} />} placement="bottom-start">
          <Button
            size="small"
            data-testid="crawl-strip"
            onClick={() => setOpen(true)}
            sx={{ minWidth: 0, py: 0, px: 0.75, lineHeight: 1.4, flexShrink: 0, whiteSpace: 'nowrap', textTransform: 'none' }}
          >
            {`${status.text}, ${status.title}${rares !== null && rares.total > 0 ? ` · ${rares.text}` : ''}`}
          </Button>
        </Tooltip>
      ) : null}
      {inside && <CrawlMarkButtons m={marks} done={snap.live?.doneTs !== undefined} />}
      {inside ? null : (
        <Button
          size="small"
          data-testid="crawl-strip-runs"
          onClick={() => setOpen(true)}
          sx={{ minWidth: 0, py: 0, px: 0.75, lineHeight: 1.4, flexShrink: 0, whiteSpace: 'nowrap', textTransform: 'none' }}
        >
          Crawl runs
        </Button>
      )}
      <CrawlRunsDialog runs={snap.runs} open={open} onClose={() => setOpen(false)}>
        <CrawlMarkHistory m={marks} />
      </CrawlRunsDialog>
    </>
  )
}

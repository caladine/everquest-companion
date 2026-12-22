// loot/itemPage/ItemWikiReports.tsx — REPORTED TO THE WIKI: the mobs the wiki's drop database has reports of this item
// off, from the copy in the wiki's data pack that ships with the app (shared/observedDrops.ts; owner, 2026-12-22,
// requirements/drop-db-submit.md). Beside "Who drops it", never in it: the wiki page's droppers and the player's own
// loot stay that panel's. Each line is the mob page's figure for this item, "Wiki: 30% of 40 reported drops": a share
// of the loot reported off that mob, never a chance per kill (shared/wikiDrops.ts). Main reads the committed copy; no
// request. Nothing reported: no panel.

import { useEffect, useState, type JSX } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import type { ObservedItemDropper, ObservedItemDroppers } from '@shared/observedDrops'
import { wikiPackDate, wikiShareText, wikiShareTooltip } from '@shared/wikiDrops'
import { ShowAllButton } from '../../../components/ShowAllButton'
import { Tooltip } from '../../../lib/Tooltip'
import { ROWS_SHOWN } from './ItemDroppers'
import { ItemPanel, MobName, ROW_SX, SUB_SX, ZoneNames, type ItemPageDoors } from './parts'

/** The pack's answer for `item`; null until main answers, and when it has none. */
function useItemWikiReports(item: string, active: boolean): ObservedItemDroppers | null {
  const [got, setGot] = useState<ObservedItemDroppers | null>(null)
  useEffect(() => {
    setGot(null)
    if (!active) return
    let alive = true
    void window.eq
      .observedDropsForItem(item)
      .then((r) => {
        if (alive) setGot(r)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [item, active])
  return got
}

function ReportLine({ row, asOf, doors }: { row: ObservedItemDropper; asOf: string; doors: ItemPageDoors }): JSX.Element {
  const share = { reports: row.reports, total: row.total, asOf }
  return (
    <Box sx={ROW_SX} data-testid="item-wiki-report">
      <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="body2" sx={{ minWidth: 0 }}>
          <MobName mob={row.npc} doors={doors} />
        </Typography>
        <Tooltip title={wikiShareTooltip(share, row.zones)}>
          <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
            {wikiShareText(share)}
          </Typography>
        </Tooltip>
      </Stack>
      <Typography variant="caption" sx={SUB_SX}>
        <ZoneNames zones={row.zones} doors={doors} />
      </Typography>
    </Box>
  )
}

export function ItemWikiReports({ item, active, doors }: { item: string; active: boolean; doors: ItemPageDoors }): JSX.Element | null {
  const got = useItemWikiReports(item, active)
  const [all, setAll] = useState(false)
  useEffect(() => {
    setAll(false)
  }, [item])
  if (got === null) return null
  const rows = all ? got.droppers : got.droppers.slice(0, ROWS_SHOWN)
  return (
    <ItemPanel title="Reported to the wiki" testId="item-wiki-reports">
      <Typography variant="caption" sx={{ ...SUB_SX, mb: 0.5 }}>
        {`The wiki's drop database, as of its data pack of ${wikiPackDate(got.builtAt)}: each mob's share of the loot players reported off it, not a chance per kill.`}
      </Typography>
      {rows.map((row) => (
        <ReportLine key={row.npc} row={row} asOf={got.builtAt} doors={doors} />
      ))}
      <ShowAllButton all={all} total={got.droppers.length} cap={ROWS_SHOWN} noun="mobs" less="Show fewer" testId="item-wiki-reports-all" onToggle={() => { setAll(!all) }} />
    </ItemPanel>
  )
}

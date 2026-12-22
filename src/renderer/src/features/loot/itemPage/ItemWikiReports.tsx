// loot/itemPage/ItemWikiReports.tsx — WHAT PLAYERS REPORTED TO THE WIKI, folded into Who drops it (owner, 2026-12-22, Q41:
// "sure as long as we can get it looking clean"; requirements/item-page.md). The mobs the wiki's drop database has reports
// of this item off come from the copy in the wiki's data pack that ships with the app (shared/observedDrops.ts); main reads
// the committed copy, no request. A mob the list already has gets its figure on its own row ("wiki 72%", ItemDroppers.tsx);
// the rest are one folded line at the end of the list, "Also reported to the wiki: N mobs". Every figure is a share of
// the loot reported off that mob, never a chance per kill (shared/wikiDrops.ts). Nothing reported: nothing drawn.
// Until 2026-12-22 this was a panel of its own under Who drops it, which named most mobs twice.

import { useEffect, useState, type JSX } from 'react'
import { Box, Collapse, Stack, Typography } from '@mui/material'
import type { ObservedItemDropper, ObservedItemDroppers } from '@shared/observedDrops'
import { wikiPackDate } from '@shared/wikiDrops'
import { ShowAllButton } from '../../../components/ShowAllButton'
import { FoldToggle } from '../../../lib/FoldToggle'
import { catalogMob, mobNameShared } from '../../../lib/itemSources'
import { MoreNames } from '../../../lib/MoreNames'
import { WikiShareFigure } from '../../../lib/WikiShareFigure'
import { MobName, ZoneName, type ItemPageDoors } from './parts'

/** The pack's answer for `item`; null until main answers, and when it has none. */
export function useItemWikiReports(item: string, active: boolean): ObservedItemDroppers | null {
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

/** One mob of the fold: its name (as the mob catalog spells it, with its page, when it knows the mob), where most of the
 *  reports came from (every zone on hover), its figure. A name several pages share opens by the name alone. */
function AlsoLine({ row, asOf, doors }: { row: ObservedItemDropper; asOf: string; doors: ItemPageDoors }): JSX.Element {
  const top = row.zones[0]
  const known = catalogMob(row.npc)
  return (
    <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 0.25 }} data-testid="item-wiki-also-row">
      <Typography variant="body2" sx={{ minWidth: 0 }}>
        <MobName mob={known?.name ?? row.npc} page={mobNameShared(row.npc) ? undefined : known?.page} doors={doors} />
        {top !== undefined && (
          <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
            {' · '}
            <ZoneName zone={top} doors={doors} />
            <MoreNames names={row.zones} shown={1} />
          </Typography>
        )}
      </Typography>
      <WikiShareFigure share={{ reports: row.reports, total: row.total, asOf }} zones={row.zones} testId="item-wiki-also-share" />
    </Stack>
  )
}

/** "Also reported to the wiki: N mobs", shut; open, the mobs the list above does not name, eight then "Show all N". */
export function WikiAlsoReported({ also, asOf, cap, doors }: { also: readonly ObservedItemDropper[]; asOf: string; cap: number; doors: ItemPageDoors }): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  // Shut again on another item, not on a kill (the rows, and so this list, are worked out again on each).
  const which = `${asOf}:${also[0]?.npc ?? ''}:${String(also.length)}`
  useEffect(() => {
    setOpen(false)
    setAll(false)
  }, [which])
  if (also.length === 0) return null
  const n = also.length
  return (
    <Box data-testid="item-wiki-also" sx={{ mt: 0.75 }}>
      <FoldToggle
        label={`Also reported to the wiki: ${String(n)} ${n === 1 ? 'mob' : 'mobs'}`}
        title={`Mobs players reported this item off to the wiki's drop database (its data pack of ${wikiPackDate(asOf)}) that the list above does not name`}
        open={open}
        onToggle={() => { setOpen(!open) }}
        testId="item-wiki-also-open"
      />
      <Collapse in={open} unmountOnExit>
        <Box sx={{ pt: 0.25 }}>
          {(all ? also : also.slice(0, cap)).map((row) => (
            <AlsoLine key={row.npc} row={row} asOf={asOf} doors={doors} />
          ))}
          <ShowAllButton all={all} total={n} cap={cap} noun="mobs" less="Show fewer" testId="item-wiki-also-all" onToggle={() => { setAll(!all) }} />
        </Box>
      </Collapse>
    </Box>
  )
}

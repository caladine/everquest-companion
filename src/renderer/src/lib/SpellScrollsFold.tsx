// lib/SpellScrollsFold.tsx — a loot list's spell scrolls as ONE folded row, "Spell scrolls (N)" (plan W9, queue
// item 6, owner 2026-12-22: "Queue it all and do it all"). Closed it says how many your classes can learn and at what
// levels; open it lists the scrolls your classes learn by that level, then the others, each with its class and level
// in front and drawn by the caller's own row, so each surface keeps its look (RULES.md rule 23). The split and the
// order are shared/lootScrolls.ts; the levels are the level unlock data's (useLevelUnlocks, rank-lowered), the
// classes the current loadout's. Offline: both ship with the app. Used by the mob page, the Maps tab's Loot here
// and Drops by mob.

import { useMemo, useState, type JSX, type ReactNode } from 'react'
import { Box, Collapse, Stack, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { ClassAbbr } from '@shared/classCombo'
import { scrollLevelText, scrollOtherLevels, scrollSummary, spellLevelIndex, splitSpellScrolls, type LootScroll, type ScrollSplit } from '@shared/lootScrolls'
import type { SpellClassLevel } from '@shared/spellLevels'
import { useLevelUnlocks } from '../features/leveling/useLevelUnlocks'
import { useCurrentClasses } from '../features/profiles/ClassComboData'

export interface ScrollLookup {
  levelsOf: (spell: string) => readonly SpellClassLevel[] | undefined
  mine: readonly ClassAbbr[]
}

/** Each spell's classes and levels, and your classes: what the split needs, read once per list. */
export function useScrollLookup(): ScrollLookup {
  const data = useLevelUnlocks()
  const mine = useCurrentClasses()
  const levelsOf = useMemo(() => spellLevelIndex([...data.spells, ...(data.withdrawn ?? [])]), [data])
  return useMemo(() => ({ levelsOf, mine }), [levelsOf, mine])
}

/** A list split into its scrolls and the rest, by the lookup above. */
export function useScrollSplit<T>(rows: readonly T[], nameOf: (row: T) => string): ScrollSplit<T> {
  const { levelsOf, mine } = useScrollLookup()
  // `nameOf` is the caller's field read; the rows decide when to split again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => splitSpellScrolls(rows, nameOf, levelsOf, mine), [rows, levelsOf, mine])
}

function ScrollRow<T>({ s, mine, children }: { s: LootScroll<T>; mine: boolean; children: ReactNode }): JSX.Element {
  const also = scrollOtherLevels(s)
  return (
    <Stack direction="row" spacing={0.75} data-testid="spell-scroll-row" sx={{ alignItems: 'baseline', minWidth: 0 }}>
      <Typography
        variant="caption"
        title={also === '' ? undefined : also}
        sx={{ flexShrink: 0, minWidth: 48, color: mine ? 'success.main' : 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
      >
        {scrollLevelText(s.at)}
      </Typography>
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>{children}</Box>
    </Stack>
  )
}

/**
 * The fold. Nothing when the list has no scrolls. `renderRow` draws one scroll as the surface draws any drop;
 * `px` lines the heading up with the surface's rows.
 */
export function SpellScrollsFold<T>({
  split,
  renderRow,
  rowKey,
  testId = 'spell-scrolls',
  px = 0
}: {
  split: ScrollSplit<T>
  renderRow: (row: T) => ReactNode
  rowKey: (row: T) => string
  testId?: string
  px?: number
}): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const { mine } = useScrollLookup()
  const n = split.mine.length + split.others.length
  if (n === 0) return null
  const summary = scrollSummary(split, mine.length > 0)
  const toggle = (): void => {
    setOpen(!open)
  }
  return (
    <Box data-testid={testId}>
      <Stack
        direction="row"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') toggle()
        }}
        data-testid={`${testId}-toggle`}
        sx={{ px, alignItems: 'center', display: 'inline-flex', cursor: 'pointer', color: 'text.secondary', '&:hover': { color: 'primary.main' } }}
      >
        <Typography variant="caption">
          {`Spell scrolls (${String(n)})`}
          {summary !== '' && ` · ${summary}`}
        </Typography>
        <ExpandMoreIcon fontSize="inherit" sx={{ transition: 'transform 120ms', transform: open ? 'rotate(180deg)' : undefined }} />
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ px }}>
          {split.mine.map((s) => (
            <ScrollRow key={rowKey(s.row)} s={s} mine>
              {renderRow(s.row)}
            </ScrollRow>
          ))}
          {split.mine.length > 0 && split.others.length > 0 && (
            <Typography variant="caption" component="div" sx={{ color: 'text.disabled', mt: 0.5 }}>
              Other classes
            </Typography>
          )}
          {split.others.map((s) => (
            <ScrollRow key={rowKey(s.row)} s={s} mine={false}>
              {renderRow(s.row)}
            </ScrollRow>
          ))}
        </Box>
      </Collapse>
    </Box>
  )
}

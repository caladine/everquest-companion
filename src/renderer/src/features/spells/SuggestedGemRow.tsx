// spells/SuggestedGemRow.tsx - ONE SUGGESTED SPELL ON ONE LINE, ITS DETAIL ON A CLICK (fork #13).
//
// Owner, 2026-12-27: "Seems all messy and overwhelming", then of the first mockup "Spell level and effective
// use level are missing": so a row is number, icon, name with its rank, the level badge ("L47 (46)", the
// level it can be used at in green, SpellLevelText.tsx), its job in plain words, a cast gem's figures, its
// tag and its buttons, all in columns. What a player must not miss stays under the row without a click: a
// swapped spell, what it does not stack with, the upgrades it needs, an older spell that beats it. The
// spell line, the next rank and where to get it open under the row.

import { type JSX, type ReactNode, useState } from 'react'
import { Box, Chip, IconButton, Stack, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { unseenTag } from '@shared/spellSetAdvice'
import { gemFiguresText, gemJobText, gemPlace, moteDownText, upgradeHintText, type SuggestedGem } from '@shared/spellSetSuggest'
import { SpellTooltip } from '../../lib/SpellCard'
import { GainLevelText } from '../../lib/SpellLevelText'
import { TINY_CHIP } from './LoadoutRows'
import { casterChipSx } from './partyPaint'
import { romanRank } from './spellbookFormat'
import SpellIcon from './SpellIcon'
import { NextRank, useSpellSources, type AdviceAt } from './SuggestedAdvice'
import { SwapButtons, SwapNotes, SwapSearch, type SwapSet } from './SuggestedSwap'

export interface GemRowProps {
  gem: SuggestedGem
  n: number
  at: AdviceAt
  showRanks: boolean
  paint: (caster: string) => string
  /** absent on a group-mate's gem: it is theirs to change */
  swap?: SwapSet
}

/**
 * The rows' columns: number, icon, name, level, job, (figures,) tag, buttons. Where the list is narrow the job,
 * tag and figures share one column and wrap in it, so the names and buttons keep their room.
 */
const LEAD = 'max-content 20px minmax(96px, max-content) max-content'
const CAST_COLUMNS = `${LEAD} max-content max-content minmax(max-content, 1fr) max-content`
const BUFF_COLUMNS = `${LEAD} minmax(0, max-content) minmax(max-content, 1fr) max-content`
const NARROW = '@container (max-width: 860px)'

/** The rows of one list, lined up. */
export function GemRows({ figures, children }: { figures: boolean; children: ReactNode }): JSX.Element {
  const columns = { gridTemplateColumns: figures ? CAST_COLUMNS : BUFF_COLUMNS, [NARROW]: { gridTemplateColumns: `${LEAD} minmax(0, 1fr) max-content` } }
  return (
    <Box sx={{ containerType: 'inline-size' }}>
      <Box sx={{ display: 'grid', columnGap: 1, ...columns }}>{children}</Box>
    </Box>
  )
}

const LINE_SX = { display: 'grid', gridTemplateColumns: 'subgrid', gridColumn: '1 / -1', alignItems: 'center', borderBottom: 1, borderColor: 'divider', py: 0.375 } as const
/** The job, tag and figures: a column each, or one where the list is narrow. */
const WHAT_SX = { display: 'contents', [NARROW]: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, minWidth: 0 } } as const
/** Under a row, lined up with its name. Its own width must not widen the columns: a long stacking note would squeeze the rest. */
const UNDER_SX = { gridColumn: '3 / -1', contain: 'inline-size' } as const

function Name({ gem, showRanks, open, onToggle }: { gem: SuggestedGem; showRanks: boolean; open: boolean; onToggle: () => void }): JSX.Element {
  const rank = showRanks ? (gem.rank ?? 0) : 0
  return (
    <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0 }}>
      <SpellTooltip name={gem.name} placement="right">
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {gem.name}
        </Typography>
      </SpellTooltip>
      {rank > 0 && (
        <Typography variant="body2" title={`Rank ${romanRank(rank)}, from your log`} data-testid="spell-suggest-rank" sx={{ color: 'text.secondary', pl: 0.25 }}>
          {romanRank(rank)}
        </Typography>
      )}
      <IconButton size="small" aria-expanded={open} aria-label={`Details of ${gem.name}`} onClick={onToggle} data-testid="spell-suggest-details-toggle" sx={{ p: 0 }}>
        <ExpandMoreIcon sx={{ fontSize: 18, transition: 'transform 120ms', transform: open ? 'rotate(180deg)' : undefined }} />
      </IconButton>
    </Stack>
  )
}

/** The two tags a row can wear: a spell nothing shows you have, and a buff cast on an enemy. */
function Tags({ gem, exported }: { gem: SuggestedGem; exported: boolean }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.5}>
      {gem.seen === false && (
        <Chip
          size="small"
          color="warning"
          variant="outlined"
          label={unseenTag(exported)}
          data-testid="spell-suggest-unseen"
          title={exported ? 'It is not in the spellbook you exported.' : 'Check your spellbook first: the app has never seen you use this spell.'}
          sx={TINY_CHIP}
        />
      )}
      {gem.enemy === true && <Chip size="small" variant="outlined" label="cast on enemy" title="You cast it on an enemy; this is what it gives you." sx={TINY_CHIP} />}
    </Stack>
  )
}

/** What must be seen without a click, under the row; nothing for most gems. */
function Notes({ gem, at, paint }: { gem: SuggestedGem; at: AdviceAt; paint: (caster: string) => string }): JSX.Element | null {
  const { needs, upgrade, alsoBy = [] } = gem
  const swapped = gem.pickedOver !== undefined || gem.contests !== undefined || gem.stackUnknown === true
  if (!swapped && needs === undefined && upgrade === undefined && alsoBy.length === 0) return null
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ ...UNDER_SX, alignItems: 'center', flexWrap: 'wrap' }}>
      <SwapNotes gem={gem} />
      {needs !== undefined && (
        <Chip
          size="small"
          color="info"
          variant="outlined"
          label={moteDownText(needs, at.level)}
          data-testid="spell-suggest-needs"
          title="Above your level: every 2 upgrades lower the level it needs by 1."
          sx={TINY_CHIP}
        />
      )}
      {upgrade !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-upgrade">
          {upgradeHintText(gem.name, upgrade)}
        </Typography>
      )}
      {alsoBy.map((name) => (
        <Chip key={name} size="small" variant="outlined" data-testid="spell-suggest-also-by" label={`or ${name}`} title="They can cast it too." sx={{ ...TINY_CHIP, ...casterChipSx(paint(name)) }} />
      ))}
    </Stack>
  )
}

/** The row's detail: its place among its kind, its spell line, its next rank and where to get it. */
function Details({ gem, at }: { gem: SuggestedGem; at: AdviceAt }): JSX.Element {
  const [source] = useSpellSources([gem.name], at.data)
  const place = gemPlace(gem)
  const row = (label: string, value: ReactNode): JSX.Element => (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="caption" component="div">
        {value}
      </Typography>
    </>
  )
  return (
    <Box data-testid="spell-suggest-details" sx={{ ...UNDER_SX, display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', columnGap: 1.5, rowGap: 0.25, py: 0.5 }}>
      {place !== undefined && row('Among its kind', `Number ${String(place)} of your spells`)}
      {row('Spell line', gem.line ?? 'Not part of a line')}
      {row('Next rank', <NextRank gem={gem} at={at} />)}
      {row('Where to get it', source.known ? source.words : 'Not known')}
    </Box>
  )
}

export function GemRow({ gem, n, at, showRanks, paint, swap }: GemRowProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const [swapping, setSwapping] = useState(false)
  const cast = swap === undefined ? gem.figures !== undefined : swap.kind === 'damage' || swap.kind === 'heal'
  return (
    <Box data-testid="spell-suggest-gem" data-spell={gem.name} sx={LINE_SX}>
      <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'right', minWidth: 16 }}>
        {n}
      </Typography>
      <SpellIcon iconId={gem.iconId} />
      <Name gem={gem} showRanks={showRanks} open={open} onToggle={() => setOpen(!open)} />
      <Chip
        size="small"
        variant="outlined"
        data-testid="spell-suggest-level"
        label={
          <>
            L<GainLevelText gain={{ gainedAt: gem.level, ...(gem.loweredAt === undefined ? {} : { loweredAt: gem.loweredAt }) }} />
          </>
        }
        sx={{ ...TINY_CHIP, height: 20, fontSize: 12, justifySelf: 'start' }}
      />
      <Box sx={WHAT_SX}>
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="spell-suggest-job">
          {gemJobText(gem)}
        </Typography>
        {cast && (
          <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', [NARROW]: { order: 1 } }} {...(gem.figures === undefined ? {} : { 'data-testid': 'spell-suggest-figures' })}>
            {gem.figures === undefined ? '' : gemFiguresText(gem.figures)}
          </Typography>
        )}
        <Tags gem={gem} exported={at.exported} />
      </Box>
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>{swap !== undefined && <SwapButtons gem={gem} set={swap} open={swapping} onToggle={() => setSwapping(!swapping)} />}</Stack>
      <Notes gem={gem} at={at} paint={paint} />
      {swapping && swap !== undefined && (
        <Box sx={{ ...UNDER_SX, py: 1 }}>
          <SwapSearch gem={gem} set={swap} onClose={() => setSwapping(false)} />
        </Box>
      )}
      {open && <Details gem={gem} at={at} />}
    </Box>
  )
}

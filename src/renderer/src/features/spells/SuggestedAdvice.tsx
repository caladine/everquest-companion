// spells/SuggestedAdvice.tsx - WHAT TO SCRIBE, UPGRADE FIRST AND SPEND MOTES ON, FOR THE SET ON SCREEN (fork #57).
//
// One line on the Suggested pane says it ("2 not seen in your spellbook · best next: ..."); its fold lists
// the spells to check or scribe with where to get them, the ones that need upgrades before you can cast
// them, and what the next mote points buy for each gem, every rank left behind its "Next rank". The rules and
// the words are in src/shared/spellSetAdvice.ts; the whole spellbook's ranking is Spells > Upgrades, one
// link away. Nothing here names a rank to stop at: none is measured.

import { Fragment, type JSX, type ReactNode, useMemo, useState } from 'react'
import { Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { RAID_ITEM_TIER_TEXT } from '@shared/itemStats'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import { moteDownInputs } from '@shared/spellMoteDown'
import type { ObservedSpellRanksSnap } from '@shared/spellRanks'
import { adviceSummary, adviseSet, gainText, unseenWords, type AdviceFlat, type AdviceGain, type AdviceRung, type SetAdvice } from '@shared/spellSetAdvice'
import { moteDownText, type SuggestedSet } from '@shared/spellSetSuggest'
import { findUnlockSpell, spellNameKey, spellSourceOfSpell, spellSourceText } from '@shared/spellSource'
import { judgedVendorRowsBySpell } from '@shared/spellVendorStock'
import { SPELL_VENDORS_MODULE, type SpellVendorsSnap } from '@shared/spellVendors'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { CellLink } from '../../lib/CellLink'
import type { FitColumn } from '../../lib/columnFit'
import { TABLE_WIDTH_KEYS } from '../../lib/columnResize'
import { FitColGroup, fitTableSx } from '../../lib/FitColGroup'
import { FoldToggle } from '../../lib/FoldToggle'
import { GameCommand } from '../../lib/GameCommand'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { SpellTooltip } from '../../lib/SpellCard'
import { useSpellUpgradesLink } from '../../lib/spellUpgradesLink'
import { useColumnFit } from '../../lib/useColumnFit'
import { ColumnResizeScope, useColumnWidths } from '../../lib/useColumnResize'
import { useModule } from '../../lib/useModule'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { romanRank, whole } from './spellbookFormat'
import { SPELL_FIT_METRICS } from './SpellbookRow'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'

/** What the advice is worked out from: the set shown and the player it is for. */
export interface AdviceQuestion {
  set: SuggestedSet
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  ranks: ObservedSpellRanksSnap | null
  /** an exported spellbook was read, so a spell it lacks is missing and not just unseen */
  exported: boolean
}

/** A spell's name with its card, as every list of the area draws one. */
function Name({ name }: { name: string }): JSX.Element {
  return (
    <SpellTooltip name={name} placement="right">
      <Typography component="span" variant="body2" sx={{ fontWeight: 500 }}>
        {name}
      </Typography>
    </SpellTooltip>
  )
}

/** One list of the fold: its heading, its line of help, its rows. */
function Block({ title, testId, children }: { title: string; testId: string; children: ReactNode }): JSX.Element {
  return (
    <Box sx={{ mt: 0.75 }} data-testid={testId}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        {title}
      </Typography>
      {children}
    </Box>
  )
}

/** A spell and a few words beside it. */
function Line({ name, words }: { name: string; words: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', py: 0.25 }} data-spell={name}>
      <Name name={name} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {words}
      </Typography>
    </Stack>
  )
}

/** The spells nothing shows you have, each with where it comes from; how to settle it when no export was read. */
function Unseen({ names, q }: { names: readonly string[]; q: AdviceQuestion }): JSX.Element | null {
  const vendors = useModule<SpellVendorsSnap>(SPELL_VENDORS_MODULE)
  const rows = useMemo(() => {
    const seen = judgedVendorRowsBySpell(vendors, q.data.spells)
    return names.map((name) => {
      const src = spellSourceOfSpell(findUnlockSpell(q.data, name), seen.get(spellNameKey(name)))
      return { name, source: src.kind === 'unknown' ? 'Where to get it is not known' : spellSourceText(src) }
    })
  }, [names, vendors, q.data])
  if (rows.length === 0) return null
  return (
    <Block title={unseenWords(q.exported)} testId="spell-advice-unseen">
      {!q.exported && <ExportHint text="You may have them." />}
      {rows.map((r) => (
        <Line key={r.name} name={r.name} words={r.source} />
      ))}
    </Block>
  )
}

/** Only an exported spellbook settles what is missing. */
function ExportHint({ text }: { text: string }): JSX.Element {
  return (
    <Typography variant="body2" component="div" sx={{ color: 'text.secondary' }} data-testid="spell-advice-export">
      {`${text} To check against your spellbook, type `}
      <GameCommand cmd="/outputfile spellbook" />
    </Typography>
  )
}

/** The gems to upgrade before they can be cast; with the higher spells left out, how to let them in. */
function Needs({ needs, q }: { needs: SetAdvice['needs']; q: AdviceQuestion }): JSX.Element | null {
  const { moteDown } = useSpellSetsView()
  const higher = useMemo(
    () => (moteDown ? 0 : moteDownInputs({ data: q.data, ranks: q.ranks, classes: q.classes, level: q.level }).needs.size),
    [moteDown, q.data, q.ranks, q.classes, q.level]
  )
  if (needs.length === 0 && higher === 0) return null
  return (
    <Block title="Upgrade before you can cast" testId="spell-advice-needs">
      {needs.map((n) => (
        <Line key={n.name} name={n.name} words={moteDownText(n.need, q.level)} />
      ))}
      {higher > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {`Upgrades would let you cast ${String(higher)} ${higher === 1 ? 'spell' : 'spells'} above your level.`}
          </Typography>
          <Button size="small" variant="outlined" data-testid="spell-advice-mote-down" onClick={() => setSpellSetsView({ moteDown: true })}>
            Offer them in this set
          </Button>
        </Stack>
      )}
    </Block>
  )
}

type Col = 'spell' | 'rank' | 'figure' | 'gain' | 'motes'
const COLS: readonly Col[] = ['spell', 'rank', 'figure', 'gain', 'motes']

/** Opens in the advice's own order: the best gain per mote point first, as Spells > Upgrades does. */
const SORT: ColumnSortSpec<Col> = { keys: COLS, initial: null, natural: namesUpNumbersDown<Col>(['spell']) }

function sortValue(g: AdviceGain, col: Col): SortValue {
  if (col === 'spell') return g.name
  if (col === 'rank') return g.rank
  if (col === 'figure') return g.from
  return col === 'gain' ? g.next.gain : g.next.motes
}

const rankText = (g: AdviceGain): string => `${g.rank > 0 ? romanRank(g.rank) : 'base'} to ${romanRank(g.next.rank)}`
const figureText = (g: AdviceGain): string => `${whole(g.from)} to ${whole(g.next.value)} ${g.measure}`

/** A long spell name takes two lines, so the cost still shows at a 900 px window. */
const FIT: readonly FitColumn<AdviceGain>[] = [
  { id: 'spell', label: 'Spell', kind: 'name', sortable: true, weight: 500, max: 168, cell: (g) => g.name },
  { id: 'rank', label: 'Next rank', kind: 'text', sortable: true, extra: 20, cell: rankText },
  { id: 'figure', label: 'Figure', kind: 'text', sortable: true, cell: figureText },
  { id: 'gain', label: 'Gain', kind: 'number', sortable: true, cell: (g) => gainText(g.next.gain) },
  { id: 'motes', label: 'Mote points', kind: 'number', sortable: true, cell: (g) => whole(g.next.motes) }
]

/** One rank of a spell: "VIII · 128 points · 402 · +4.2%". */
function Rung({ r }: { r: AdviceRung }): JSX.Element {
  return (
    <Box component="span" sx={{ display: 'grid', gridTemplateColumns: 'subgrid', gridColumn: '1 / -1' }} data-testid="spell-advice-rung">
      <span>{romanRank(r.rank)}</span>
      <span>{r.raid === true ? RAID_ITEM_TIER_TEXT : `${String(r.motes)} mote ${r.motes === 1 ? 'point' : 'points'}`}</span>
      <span>{whole(r.value)}</span>
      <span>{gainText(r.gain)}</span>
    </Box>
  )
}

function GainRow({ g, open, onToggle }: { g: AdviceGain; open: boolean; onToggle: () => void }): JSX.Element {
  return (
    <Fragment>
      <TableRow data-testid="spell-advice-row" data-spell={g.name}>
        <TableCell>
          <Name name={g.name} />
        </TableCell>
        <TableCell>
          <FoldToggle label={rankText(g)} open={open} onToggle={onToggle} testId="spell-advice-ranks" title="Every rank left, what it costs and what it adds" />
        </TableCell>
        <TableCell>{figureText(g)}</TableCell>
        <TableCell align="right">{gainText(g.next.gain)}</TableCell>
        <TableCell align="right">{whole(g.next.motes)}</TableCell>
      </TableRow>
      {open && (
        <TableRow data-testid="spell-advice-rungs">
          <TableCell colSpan={COLS.length}>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, max-content)', columnGap: 2, pl: 2, fontSize: 13, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
              {g.rungs.map((r) => (
                <Rung key={r.rank} r={r} />
              ))}
            </Box>
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  )
}

/** What the next mote points buy, per gem. */
function NextMotes({ next }: { next: readonly AdviceGain[] }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.spellSetAdvice, SORT)
  const rows = useMemo(() => sortByColumn(next, sort.sort, sortValue, (g) => g.name), [next, sort.sort])
  const widths = useColumnWidths(TABLE_WIDTH_KEYS.spellSetAdvice)
  const fit = useColumnFit(FIT, next, SPELL_FIT_METRICS, widths.user)
  const [open, setOpen] = useState<string | null>(null)
  const head = (col: Col, label: string, right = false): JSX.Element => (
    <SortHeadCell col={col} state={sort} align={right ? 'right' : 'left'} testid={`spell-advice-sort-${col}`}>
      {label}
    </SortHeadCell>
  )
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <ColumnResizeScope widths={widths} cols={FIT} ids={COLS} flex="spell" fit={fit} metrics={SPELL_FIT_METRICS} testId="spell-advice">
        <Table size="small" data-testid="spell-advice-table" sx={fitTableSx(fit)}>
          <FitColGroup ids={COLS} fit={fit} flex="spell" />
          <TableHead>
            <TableRow>
              {head('spell', 'Spell')}
              {head('rank', 'Next rank')}
              {head('figure', 'Figure')}
              {head('gain', 'Gain', true)}
              {head('motes', 'Mote points', true)}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((g) => (
              <GainRow key={g.name} g={g} open={open === g.name} onToggle={() => setOpen(open === g.name ? null : g.name)} />
            ))}
          </TableBody>
        </Table>
      </ColumnResizeScope>
    </Box>
  )
}

/** The spells motes do not improve in numbers, each with what they do buy. */
function Flat({ flat }: { flat: readonly AdviceFlat[] }): JSX.Element | null {
  if (flat.length === 0) return null
  return (
    <Block title="No gain measured" testId="spell-advice-flat">
      {flat.map((f) => (
        <Line key={f.name} name={f.name} words={f.words} />
      ))}
    </Block>
  )
}

function Details({ advice, q }: { advice: SetAdvice; q: AdviceQuestion }): JSX.Element {
  const openUpgrades = useSpellUpgradesLink()
  return (
    <Box data-testid="spell-advice-details" sx={{ pl: 1, borderLeft: 2, borderColor: 'divider' }}>
      {advice.blind && <ExportHint text="The app has not seen any of your spells yet." />}
      <Unseen names={advice.unseen} q={q} />
      <Needs needs={advice.needs} q={q} />
      {advice.next.length > 0 && (
        <Block title="What the next motes buy" testId="spell-advice-next">
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Best gain per mote point first. Each rank adds about as much as the last and costs twice the points; how far to go is up to you.
          </Typography>
          <NextMotes next={advice.next} />
          {advice.next.some((n) => !n.rankSeen) && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-advice-from-base">
              A spell the log has not seen you cast is counted from base.
            </Typography>
          )}
        </Block>
      )}
      <Flat flat={advice.flat} />
      {openUpgrades !== null && (
        <Typography variant="body2" sx={{ mt: 0.75 }} data-testid="spell-advice-upgrades">
          <CellLink text="Every spell you hold, in Upgrades" onOpen={openUpgrades} />
        </Typography>
      )}
    </Box>
  )
}

/** The line and its fold. Open or closed outlives the pane and the tab (spellSetsViewPicks.ts). */
export default function SuggestedAdvice(q: AdviceQuestion): JSX.Element {
  const { advice: open } = useSpellSetsView()
  const { set, data, level, ranks } = q
  const advice = useMemo(() => adviseSet(set.gems, { spells: data.spells, level, ranks }), [set.gems, data.spells, level, ranks])
  return (
    <Box sx={{ mb: 0.75 }} data-testid="spell-advice">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="body2" data-testid="spell-advice-summary">
          {`To do: ${adviceSummary(advice, q.exported)}.`}
        </Typography>
        <FoldToggle label={open ? 'less' : 'more'} open={open} onToggle={() => setSpellSetsView({ advice: !open })} testId="spell-advice-toggle" title="Spells to scribe, to upgrade first, and what motes buy" />
      </Stack>
      {open && <Details advice={advice} q={q} />}
    </Box>
  )
}

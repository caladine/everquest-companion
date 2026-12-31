// spells/SuggestedAdvice.tsx - WHAT TO SCRIBE, UPGRADE FIRST AND SPEND MOTES ON, FOR THE SET ON SCREEN (fork #57).
//
// What two of the folds over the list open (SuggestedHead.tsx): the missing spells with where to
// get them; and the ones that need upgrades before you can cast them with what the next motes buy for
// each gem, every rank left behind its "Next rank". One gem's own next rank is on its row's detail. The rules
// and the words are in src/shared/spellSetAdvice.ts; the whole spellbook's ranking is Spells > Upgrades, one
// link away. Nothing here names a rank to stop at: none is measured.
//
// A COST IS SAID IN MOTES (owner, 2026-12-27: "sort of useless to list how many points i need to level a spell, i
// need to know how many of what i have i need to dump in, or, if I don't have enough, give me the optimal"): which
// of the player's own go in, then what to get, by the Mote calculator's own plan (shared/spellMotes.ts).
//
// SHORT UNTIL ASKED (same day: "it is not obvious how to minimize the giant mote upgrade info"): the table draws its
// best five, or the best three of each kind, with "Show all N spells" (ShowAllButton), the spells no rank improves sit
// behind one line, and each fold's panel has its own Close at its foot (SuggestedHead.tsx).

import { Fragment, type JSX, type ReactNode, useMemo, useState } from 'react'
import { Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { RAID_ITEM_TIER_TEXT } from '@shared/itemStats'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import { moteDownInputs } from '@shared/spellMoteDown'
import { rankMotesWords, spellMotesWords, type SpellMoteInputs } from '@shared/spellMotes'
import type { ObservedSpellRanksSnap } from '@shared/spellRanks'
import { gainsText, type GainKind } from '@shared/spellRankGain'
import { adviseSet, gainsByKind, gainSize, kindsOf, motesSplit, nextGainText, unseenWords, type AdviceFlat, type AdviceGain, type AdviceRung, type MotesSplit, type SetAdvice } from '@shared/spellSetAdvice'
import { moteDownText, type SuggestedGem, type SuggestQuery } from '@shared/spellSetSuggest'
import { findUnlockSpell, spellNameKey, spellSourceOfSpell, spellSourceText } from '@shared/spellSource'
import { judgedVendorRowsBySpell } from '@shared/spellVendorStock'
import { SPELL_VENDORS_MODULE, type SpellVendorsSnap } from '@shared/spellVendors'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { ShowAllButton } from '../../components/ShowAllButton'
import { CellLink } from '../../lib/CellLink'
import type { FitColumn } from '../../lib/columnFit'
import { TABLE_WIDTH_KEYS } from '../../lib/columnResize'
import { FitColGroup, fitTableSx } from '../../lib/FitColGroup'
import { FoldToggle } from '../../lib/FoldToggle'
import { GameCommand } from '../../lib/GameCommand'
import InfoTip from '../../lib/InfoTip'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useMotesLink } from '../../lib/motesLink'
import { SpellTooltip } from '../../lib/SpellCard'
import { useSpellUpgradesLink } from '../../lib/spellUpgradesLink'
import { useColumnFit } from '../../lib/useColumnFit'
import { ColumnResizeScope, useColumnWidths } from '../../lib/useColumnResize'
import { useModule } from '../../lib/useModule'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { romanRank, UNSTATED, whole } from './spellbookFormat'
import { SPELL_FIT_METRICS } from './SpellbookRow'
import { UnseenChip } from './UnseenChip'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'

/** The player the set is for, which the advice and the rows' details are worked out from. */
export interface AdviceAt {
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  ranks: ObservedSpellRanksSnap | null
  /** an exported spellbook was read, so a spell it lacks is missing and not just unseen */
  exported: boolean
  /** the set on screen, for a row's own next rank: a stat another gem takes away is no gain */
  gems?: readonly SuggestedGem[]
  /** the game's rows the set was built with, for a buff's length; absent when it was built without */
  views?: SuggestQuery['views']
  /** the Mote calculator's table and the player's counts, to say a cost in motes (useSpellMotes.ts); null until read */
  motes: SpellMoteInputs | null
}

/** A needed upgrade in motes: "use 1 Major mote you hold". */
export function needMotes(at: Pick<AdviceAt, 'motes'>, need: { from: number; rank: number; motes: number }): string {
  return spellMotesWords(at.motes, need.from, need.rank, need.motes)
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

/** A spell and a few words beside it; `mark` is its "missing" / "not seen" chip. */
function Line({ name, words, mark }: { name: string; words: string; mark?: ReactNode }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', py: 0.25 }} data-spell={name}>
      <Name name={name} />
      {mark}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {words}
      </Typography>
    </Stack>
  )
}

/** Where each spell comes from, in words, in the order asked. */
export function useSpellSources(names: readonly string[], data: LevelUnlockData): { name: string; words: string; known: boolean }[] {
  const vendors = useModule<SpellVendorsSnap>(SPELL_VENDORS_MODULE)
  const seen = useMemo(() => judgedVendorRowsBySpell(vendors, data.spells), [vendors, data.spells])
  return names.map((name) => {
    const src = spellSourceOfSpell(findUnlockSpell(data, name), seen.get(spellNameKey(name)))
    const known = src.kind !== 'unknown'
    return { name, words: known ? spellSourceText(src) : 'Where to get it is not known', known }
  })
}

/** The spells nothing shows you have, each with where it comes from; how to settle it when no export was read. */
function Unseen({ names, at }: { names: readonly string[]; at: AdviceAt }): JSX.Element | null {
  const rows = useSpellSources(names, at.data)
  if (rows.length === 0) return null
  return (
    <Block title={unseenWords(at.exported)} testId="spell-advice-unseen">
      {!at.exported && <ExportHint text="You may have them." />}
      {rows.map((r) => (
        <Line key={r.name} name={r.name} words={r.words} />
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
function Needs({ needs, at }: { needs: SetAdvice['needs']; at: AdviceAt }): JSX.Element | null {
  const { moteDown } = useSpellSetsView()
  const higher = useMemo(
    () => (moteDown ? 0 : moteDownInputs({ data: at.data, ranks: at.ranks, classes: at.classes, level: at.level }).needs.size),
    [moteDown, at]
  )
  if (needs.length === 0 && higher === 0) return null
  return (
    <Block title="Upgrade before you can cast" testId="spell-advice-needs">
      {needs.map((n) => (
        <Line key={n.name} name={n.name} words={moteDownText(n.need, at.level, needMotes(at, n.need))} mark={n.unseen === true && <UnseenChip exported={at.exported} />} />
      ))}
      {higher > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {`Upgrades can bring ${String(higher)} higher ${higher === 1 ? 'spell' : 'spells'} down to your level.`}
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

/** Opens in the advice's own order: the best gain for its cost first. */
const SORT: ColumnSortSpec<Col> = { keys: COLS, initial: null, natural: namesUpNumbersDown<Col>(['spell']) }

function sortValue(g: AdviceGain, col: Col): SortValue {
  if (col === 'spell') return g.name
  if (col === 'rank') return g.rank
  if (col === 'figure') return g.from
  return col === 'gain' ? gainSize(g) : g.next.motes
}

const rankText = (g: AdviceGain): string => `${g.rank > 0 ? romanRank(g.rank) : 'base'} to ${romanRank(g.next.rank)}`

/** "365 to 376 HP", a buff's weightiest stat; "15 ATK" where the next rank leaves it; "-" for a gain in words. */
const figureText = (g: AdviceGain): string => (g.from === undefined || g.next.value === undefined ? UNSTATED : `${whole(g.from)}${whole(g.from) === whole(g.next.value) ? '' : ` to ${whole(g.next.value)}`} ${g.measure}`)

/** The row names two stats of a many-stat spell; its "Next rank" lists them all. */
const rowGain = (g: AdviceGain): string => nextGainText(g, 2)

/** The next rank's cost in motes: the player's own that go in, then what to get. */
const nextMotes = (g: AdviceGain, motes: SpellMoteInputs | null): string => spellMotesWords(motes, g.rank, g.next.rank, g.next.motes)

/**
 * A long spell name, figure or gain takes two lines, so the cost still shows at a 900 px window. The motes are the column that takes
 * the room the others leave: one line in a wide window, and in a narrow one they wrap at their words in the little
 * width the column is sure of (its `max`), never off the panel's edge.
 */
function fitColumns(motes: SpellMoteInputs | null): readonly FitColumn<AdviceGain>[] {
  return [
    { id: 'spell', label: 'Spell', kind: 'name', sortable: true, weight: 500, max: 168, cell: (g) => g.name },
    { id: 'rank', label: 'Next rank', kind: 'text', sortable: true, extra: 20, cell: rankText },
    { id: 'figure', label: 'Figure', kind: 'text', sortable: true, max: 116, cell: figureText },
    { id: 'gain', label: 'Gain', kind: 'text', sortable: true, max: 100, cell: rowGain },
    { id: 'motes', label: 'Motes', kind: 'text', sortable: true, max: 104, cell: (g) => nextMotes(g, motes) }
  ]
}

const costText = (r: AdviceRung, motes: SpellMoteInputs | null): string => (r.raid === true ? RAID_ITEM_TIER_TEXT : rankMotesWords(motes, r.rank, r.motes))

/** One rank of a spell: "VIII · 8 Major motes or 4 Major fragments · 402 · +12 HP". */
function Rung({ r, motes }: { r: AdviceRung; motes: SpellMoteInputs | null }): JSX.Element {
  return (
    <Box component="span" sx={{ display: 'grid', gridTemplateColumns: 'subgrid', gridColumn: '1 / -1' }} data-testid="spell-advice-rung">
      <span>{romanRank(r.rank)}</span>
      <span>{costText(r, motes)}</span>
      <span>{r.value === undefined ? '' : whole(r.value)}</span>
      <span>{r.gains.length === 0 ? 'no change' : gainsText(r.gains)}</span>
    </Box>
  )
}

/** Every rank left of a spell, lined up: each rank's own cost, as what to get for it. */
function Rungs({ rungs, motes }: { rungs: readonly AdviceRung[]; motes: SpellMoteInputs | null }): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, max-content) minmax(0, 1fr)', columnGap: 2, pl: 2, fontSize: 13, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
      {rungs.map((r) => (
        <Rung key={r.rank} r={r} motes={motes} />
      ))}
    </Box>
  )
}

function GainRow({ g, motes, open, onToggle }: { g: AdviceGain; motes: SpellMoteInputs | null; open: boolean; onToggle: () => void }): JSX.Element {
  return (
    <Fragment>
      <TableRow data-testid="spell-advice-row" data-spell={g.name}>
        <TableCell>
          <Name name={g.name} /> {g.unseen === true && <UnseenChip exported={false} />}
        </TableCell>
        <TableCell>
          <FoldToggle label={rankText(g)} open={open} onToggle={onToggle} testId="spell-advice-ranks" title="Every rank left, what it costs and what it adds" />
        </TableCell>
        <TableCell>{figureText(g)}</TableCell>
        <TableCell data-testid="spell-advice-gain">{rowGain(g)}</TableCell>
        <TableCell data-testid="spell-advice-motes">{nextMotes(g, motes)}</TableCell>
      </TableRow>
      {open && (
        <TableRow data-testid="spell-advice-rungs">
          <TableCell colSpan={COLS.length}>
            <Rungs rungs={g.rungs} motes={motes} />
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  )
}

/** The rows the table draws until "Show all" is pressed: of the one kind, or of each kind when there are several. */
const NEXT_SHOWN = 5
const NEXT_SHOWN_EACH = 3

const KIND_HEAD: Readonly<Record<GainKind, string>> = { damage: 'Damage', proc: 'Weapon procs', heal: 'Healing', buff: 'Buffs', debuff: 'Debuffs' }

/** A kind's heading inside the table. */
function KindRow({ kind }: { kind: GainKind }): JSX.Element {
  return (
    <TableRow data-testid="spell-advice-kind" data-kind={kind}>
      <TableCell colSpan={COLS.length} sx={{ borderBottom: 0, pb: 0 }}>
        <Typography variant="overline" sx={{ color: 'text.secondary' }}>
          {KIND_HEAD[kind]}
        </Typography>
      </TableCell>
    </TableRow>
  )
}

/** What the next motes buy, per gem. A spell proved missing is not in it (`motesSplit`), so an unseen one here is "not seen". */
function NextMotes({ next, motes }: { next: readonly AdviceGain[]; motes: SpellMoteInputs | null }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.spellSetAdvice, SORT)
  const [all, setAll] = useState(false)
  const several = kindsOf(next).length > 1
  const cap = several ? NEXT_SHOWN_EACH : NEXT_SHOWN
  const { groups, short } = useMemo(() => gainsByKind(sortByColumn(next, sort.sort, sortValue, (g) => g.name), { kinds: kindsOf(next), cap, all }), [next, sort.sort, all, cap])
  const cols = useMemo(() => fitColumns(motes), [motes])
  const widths = useColumnWidths(TABLE_WIDTH_KEYS.spellSetAdvice)
  const fit = useColumnFit(cols, next, SPELL_FIT_METRICS, widths)
  const [open, setOpen] = useState<string | null>(null)
  const head = (col: Col, label: string): JSX.Element => (
    <SortHeadCell col={col} state={sort} testid={`spell-advice-sort-${col}`}>
      {label}
    </SortHeadCell>
  )
  return (
    <Stack>
      <Box sx={{ overflowX: 'auto' }}>
        <ColumnResizeScope widths={widths} cols={cols} ids={COLS} flex="motes" fit={fit} metrics={SPELL_FIT_METRICS} testId="spell-advice">
          <Table ref={widths.tableRef} size="small" data-testid="spell-advice-table" sx={fitTableSx(fit)}>
            <FitColGroup ids={COLS} fit={fit} flex="motes" />
            <TableHead>
              <TableRow>
                {head('spell', 'Spell')}
                {head('rank', 'Next rank')}
                {head('figure', 'Figure')}
                {head('gain', 'Gain')}
                {head('motes', 'Motes')}
              </TableRow>
            </TableHead>
            <TableBody>
              {groups.map(({ kind, rows }) => (
                <Fragment key={kind}>
                  {several && <KindRow kind={kind} />}
                  {rows.map((g) => (
                    <GainRow key={g.name} g={g} motes={motes} open={open === g.name} onToggle={() => setOpen(open === g.name ? null : g.name)} />
                  ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </ColumnResizeScope>
      </Box>
      <ShowAllButton all={all} total={next.length} cap={short} noun="spells" less="Show fewer" onToggle={() => setAll(!all)} testId="spell-advice-show-all" />
    </Stack>
  )
}

/** The next rank in words: "base to I: +39 dmg (650 to 689 dmg); use 1 Minor mote you hold". */
const nextRankText = (g: AdviceGain, motes: SpellMoteInputs | null): string => `${rankText(g)}: ${nextGainText(g)}${g.from === undefined ? '' : ` (${figureText(g)})`}; ${nextMotes(g, motes)}`

/** The spells an exported spellbook proves missing: what motes would buy once they are scribed. */
function Later({ later, motes }: { later: MotesSplit['later']; motes: SpellMoteInputs | null }): JSX.Element | null {
  if (later.next.length + later.flat.length === 0) return null
  return (
    <Block title="Once you have them" testId="spell-advice-later">
      {later.next.map((g) => (
        <Line key={g.name} name={g.name} words={nextRankText(g, motes)} mark={<UnseenChip exported />} />
      ))}
      {later.flat.map((f) => (
        <Line key={f.name} name={f.name} words={f.words} mark={<UnseenChip exported />} />
      ))}
    </Block>
  )
}

/** The spells motes do not improve in numbers, each with what they do buy: one line until it is opened. */
function Flat({ flat }: { flat: readonly AdviceFlat[] }): JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (flat.length === 0) return null
  return (
    <Box sx={{ mt: 0.75 }} data-testid="spell-advice-flat">
      <FoldToggle label={`${String(flat.length)} with no measured gain`} open={open} onToggle={() => setOpen(!open)} testId="spell-advice-flat-toggle" />
      {open &&
        flat.map((f) => (
          <Line key={f.name} name={f.name} words={f.words} mark={f.unseen === true && <UnseenChip exported={false} />} />
        ))}
    </Box>
  )
}

/** With no count read, a cost can only say what to get: where the player's own are read. */
function CountsHint({ motes }: { motes: SpellMoteInputs | null }): JSX.Element | null {
  const openMotes = useMotesLink()
  if (motes?.held !== null) return null
  return (
    <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid="spell-advice-counts">
      {'Your own motes are not counted yet. '}
      {openMotes === null ? 'Read them in the Mote calculator.' : <CellLink text="Read them in the Mote calculator" onOpen={openMotes} />}
    </Typography>
  )
}

/** The missing fold: what the app has not seen you have, or that it knows none of your spells yet. */
export function MissingPanel({ advice, at }: { advice: SetAdvice; at: AdviceAt }): JSX.Element {
  return (
    <Box data-testid="spell-advice-missing">
      {advice.blind && <ExportHint text="The app has not seen any of your spells yet." />}
      <Unseen names={advice.unseen} at={at} />
    </Box>
  )
}

/** How to read the table: what comes last, what a cast's number is, and why no Greater mote is named. */
const ORDER_TIP = 'Gains of 1 point come last. A cast counts one target and every tick. Motes to get stop at Major, the best sure drop.'

/** The motes fold: what to upgrade first, what the next points buy, and what they do not move. */
export function MotesPanel({ advice, at }: { advice: SetAdvice; at: AdviceAt }): JSX.Element {
  const openUpgrades = useSpellUpgradesLink()
  const { now, later } = useMemo(() => motesSplit(advice, at.exported), [advice, at.exported])
  return (
    <Box data-testid="spell-advice-details">
      <Needs needs={advice.needs} at={at} />
      {now.next.length === 0 && later.next.length > 0 && (
        <Typography variant="body2" sx={{ mt: 0.75 }} data-testid="spell-advice-none">
          No measured gain on the spells you have.
        </Typography>
      )}
      {now.next.length > 0 && (
        <Block title="What the next motes buy" testId="spell-advice-next">
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-advice-order">
              Best gain for its cost first.
            </Typography>
            <InfoTip title={ORDER_TIP} label={ORDER_TIP} />
          </Stack>
          <CountsHint motes={at.motes} />
          <NextMotes next={now.next} motes={at.motes} />
          {now.next.some((n) => !n.rankSeen) && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-advice-from-base">
              A spell the log has not seen you cast is counted from base.
            </Typography>
          )}
        </Block>
      )}
      <Flat flat={now.flat} />
      <Later later={later} motes={at.motes} />
      {openUpgrades !== null && (
        <Typography variant="body2" sx={{ mt: 0.75 }} data-testid="spell-advice-upgrades">
          <CellLink text="Every spell you hold, in Upgrades" onOpen={openUpgrades} />
        </Typography>
      )}
    </Box>
  )
}

/** One gem's next rank on its row: "base to I: +39 dmg (650 to 689 dmg); use 1 Minor mote you hold", and every later rank on a click. */
export function NextRank({ gem, at }: { gem: SuggestedGem; at: AdviceAt }): JSX.Element {
  const [open, setOpen] = useState(false)
  const { next, flat } = useMemo(() => adviseSet([gem], { spells: at.data.spells, level: at.level, ranks: at.ranks, classes: at.classes, views: at.views, among: at.gems }), [gem, at])
  const g = next.at(0)
  if (g === undefined) return <>{flat.at(0)?.words ?? 'Not known'}</>
  return (
    <>
      {`${at.exported && gem.seen === false ? 'Once you have it, ' : ''}${nextRankText(g, at.motes)} `}
      <FoldToggle label="every rank" open={open} onToggle={() => setOpen(!open)} testId="spell-suggest-details-ranks" />
      {open && <Rungs rungs={g.rungs} motes={at.motes} />}
    </>
  )
}

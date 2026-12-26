// motes/MoteMixTable.tsx — the step table with Both picked (dshep82, issue #56, 2026-12-26): each step done with motes
// and fragments together. The same table as MoteStepTable.tsx, and its parts; every count says which family it is.
// The sums are shared/moteMix.ts. With no count known a step is shown both ways and nothing is called enough or short.

import { fmtCount } from '../../../../../shared/fmtCount'
import type { JSX } from 'react'
import { Box, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import type { MoteQuery, MoteTable } from '@shared/moteCalc'
import { bothHeld, moteQuery, type MoteCalcState } from '@shared/moteCalcState'
import { beyondNote, FAMILY_WORD, familyList, halfNote, MIX_NOTHING, MIX_UNREAD, mixBuy, mixCarried, mixEnoughText, mixGet, mixRule, mixSavingsText, mixShort, mixShortText, mixSpentText, mixSpill, mixUses, mixVoidNote, plural, stepName, voidCount } from '@shared/moteCalcText'
import { mixBuys, mixCounts, mixPlan, mixSavings, type MixPlan, type MixRow, type MixStep } from '@shared/moteMix'
import { COUNT_SX, Note, PlainCells, TableControls, voidRule } from './MoteStepTable'
import { useMoteCalc, useMoteFeed } from './moteStore'

const rowKey = (r: MixRow): string => `${String(r.from)}${'half' in r && r.half === true ? '-half' : ''}`

/** The lines of the Use cell: the player's own, then what is still to get. */
function useLines(r: MixStep, blank: boolean): { own: string[]; notes: string[] } {
  const notes = r.covered > 0 ? [`Spare copies cover ${fmtCount(r.covered)} of the points.`] : []
  if (!blank) notes.push(...[mixCarried(r), mixSpill(r)].filter((t) => t !== ''))
  if (r.use.length === 0) return { own: r.short === 0 ? [MIX_NOTHING] : [mixBuy(r)], notes }
  return { own: mixUses(r.use), notes: r.short === 0 ? notes : [...notes, mixGet(r)] }
}

function MixCells({ r, blank }: { r: MixStep; blank: boolean }): JSX.Element {
  const lines = useLines(r, blank)
  return (
    <>
      <TableCell data-testid={`mote-mix-use-${String(r.from)}`}>
        {lines.own.map((t) => (
          <Typography key={t} variant="body2" sx={{ fontWeight: 600 }}>
            {t}
          </Typography>
        ))}
        {lines.notes.map((t) => (
          <Note key={t}>{t}</Note>
        ))}
      </TableCell>
      <TableCell align="right" data-testid={`mote-count-${String(r.from)}`} sx={{ whiteSpace: 'nowrap' }}>
        {mixCounts(r).map((c) => (
          <Box key={c.fam}>
            {c.or && (
              <Typography component="span" variant="caption" sx={{ color: 'text.secondary', mr: 0.5 }}>
                or
              </Typography>
            )}
            <Box component="span" sx={COUNT_SX}>
              {fmtCount(c.n)}
            </Box>
            <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 0.5 }}>
              {`${FAMILY_WORD[c.fam]}${c.n === 1 ? '' : 's'}`}
            </Typography>
          </Box>
        ))}
      </TableCell>
      <TableCell align="right" data-testid={`mote-have-${String(r.from)}`} sx={{ whiteSpace: 'nowrap' }}>
        {blank ? <Note>not read</Note> : <Note tone={r.short > 0 ? 'error.main' : 'success.main'}>{r.short > 0 ? mixShort(r) : 'enough'}</Note>}
      </TableCell>
    </>
  )
}

/** What a step no mote does says under its name, a void mote's in both families. */
function plainNote(r: Exclude<MixRow, MixStep>, s: MoteCalcState, table: MoteTable, q: MoteQuery): string {
  if (r.kind === 'beyond') return beyondNote(s.cur === r.from ? s.x : 0)
  if (r.kind !== 'void') return r.half === true ? halfNote(s.kind, null) : ''
  return mixVoidNote(s.kind, r, mixSavings(table, q, [r], 'm').takes, mixSavings(table, q, [r], 'f').takes)
}

/** Short, and what to get; or enough, and where the item ends. */
const verdict = (plan: MixPlan, s: MoteCalcState): string => (plan.short > 0 ? mixShortText(plan.short, mixBuys(plan.rows, 'm'), mixBuys(plan.rows, 'f')) : mixEnoughText(plan.end, s.kind === 'item'))

/** The one line for the goal in force; with no count known, why each step is shown both ways. */
const ruleLine = (blank: boolean, s: MoteCalcState): string => (blank ? MIX_UNREAD : mixRule(s.kind === 'item' ? s.goal : null))

/** All the steps together: the player's own that go in, and what is missing. */
function Totals({ plan, blank, s, saved }: { plan: MixPlan; blank: boolean; s: MoteCalcState; saved: string }): JSX.Element | null {
  const spent = voidCount(plan.voids, plan.beyonds)
  if (plan.points === 0 && spent === '') return null
  const motes = plan.points === 0 ? '' : blank ? `${familyList(mixBuys(plan.rows, 'm'), 'm')}, or ${familyList(mixBuys(plan.rows, 'f'), 'f')}` : mixSpentText(plan.spent)
  const head = plan.points === 0 ? 'All together:' : `All together, ${plural(plan.points, 'point')}:`
  const list = [motes, spent].filter((t) => t !== '').join(', and ')
  return (
    <Stack spacing={0.25} data-testid="mote-totals">
      <Typography variant="body2">
        <b>{head}</b>
        {` ${list}.`}
      </Typography>
      {saved !== '' && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="mote-void-saves">
          {saved}
        </Typography>
      )}
      {!blank && plan.points > 0 && (
        <Typography variant="body2" sx={{ color: plan.short > 0 ? 'error.main' : 'success.main' }} data-testid="mote-short">
          {verdict(plan, s)}
        </Typography>
      )}
      {plan.points > 0 && <Note>{ruleLine(blank, s)}</Note>}
      <Note>{voidRule(s)}</Note>
    </Stack>
  )
}

export function MoteMixTable({ table }: { table: MoteTable }): JSX.Element {
  const s = useMoteCalc()
  const held = bothHeld(s, useMoteFeed())
  const q = moteQuery(s)
  const plan = mixPlan(table, q, { m: held.m.counts, f: held.f.counts }, s.goal)
  const saved = mixSavingsText(mixSavings(table, q, plan.rows, 'm'), mixSavings(table, q, plan.rows, 'f'))
  return (
    <Paper variant="outlined" sx={{ p: 1.5, minWidth: 0 }}>
      <Stack spacing={1}>
        <TableControls s={s} />
        <Table size="small" data-testid="mote-steps" sx={{ '& td': { verticalAlign: 'top' }, '& td, & th': { px: 1 }, '& th': { whiteSpace: 'nowrap' } }}>
          <TableHead>
            <TableRow>
              <TableCell>Step</TableCell>
              <TableCell>Use</TableCell>
              <TableCell align="right">How many</TableCell>
              <TableCell align="right">You hold</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {plan.rows.map((r) => (
              <TableRow key={rowKey(r)} data-testid="mote-step" data-step={rowKey(r)}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <b>{stepName(r)}</b>
                  {r.need > 0 && <Note>{plural(r.need, 'point')}</Note>}
                </TableCell>
                {r.kind === 'mix' ? <MixCells r={r} blank={held.blank} /> : <PlainCells r={r} note={plainNote(r, s, table, q)} />}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Totals plan={plan} blank={held.blank} s={s} saved={saved} />
      </Stack>
    </Paper>
  )
}

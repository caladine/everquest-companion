// motes/MoteHoldings.tsx — what the player holds of one family: the Currencies section's own counts, a box a grade.
// With Both picked (issue #56) it is both families, side by side. A grade says what it is for, since its name does not
// (owner, 2026-12-26: "not everyone knows the names vs what their used for").
// Typing over one is a what-if kept in the calculator alone; one press puts the read counts back.

import { useState, type JSX } from 'react'
import { Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { MOTE_GRADES, pointsOf, type MoteFamily } from '@shared/moteCalc'
import { bothHeld, heldCounts, putBackCounts, typeCount, type HeldCounts, type MoteCalcState, type MoteFeed } from '@shared/moteCalcState'
import { plural } from '@shared/moteCalcText'
import { FoldToggle } from '../../../lib/FoldToggle'
import DraftNumberField from '../../../components/DraftNumberField'
import { ViewToggle, type ViewChoiceOption } from '../../../components/ViewToggle'
import { formatDateTime } from '../../../lib/formatDate'
import { setMoteCalc, useMoteCalc, useMoteFeed } from './moteStore'

/** A typed text as a whole number in 0..max; undefined while it is not one. */
export const wholeUpTo =
  (max: number) =>
  (text: string): number | undefined => {
    const n = Math.floor(Number(text))
    return text.trim() === '' || !Number.isFinite(n) ? undefined : Math.min(max, Math.max(0, n))
  }

type FamilyChoice = MoteFamily | 'both'
const FAMILIES: readonly ViewChoiceOption<FamilyChoice>[] = [
  { value: 'm', label: 'Motes', testId: 'mote-family-m' },
  { value: 'f', label: 'Fragments', testId: 'mote-family-f' }
]
const WITH_BOTH: readonly ViewChoiceOption<FamilyChoice>[] = [...FAMILIES, { value: 'both', label: 'Both', title: 'Spend motes and fragments together', testId: 'mote-family-both' }]

/** The grades picked for a step are one family's, so another family drops them; Both keeps them for the way back. */
function pickFamily(s: MoteCalcState, to: FamilyChoice, both: boolean): MoteCalcState {
  if (to === 'both') return { ...s, mix: true }
  return { ...s, fam: to, mix: both ? false : s.mix, picks: to === s.fam ? s.picks : {} }
}

/** Motes | Fragments, the family every count and step is in. `both`: and Both, the steps done with the two together. */
export function FamilyToggle({ both = false }: { both?: boolean }): JSX.Element {
  const { fam, mix } = useMoteCalc()
  return (
    <ViewToggle
      label={both ? 'Motes, fragments or both' : 'Motes or fragments'}
      value={both && mix ? 'both' : fam}
      options={both ? WITH_BOTH : FAMILIES}
      onChange={(to) => setMoteCalc((s) => pickFamily(s, to, both))}
    />
  )
}

const FAMILY_NAME: Readonly<Record<MoteFamily, string>> = { m: 'Mote', f: 'Fragment' }

/** The most a box takes: four digits, as wide as it is (owner, 2026-12-26). A bigger count already in it stays. */
const HELD_BOX_MAX = 9_999

/** One grade's box. `fam`: the family it is of, where that is not the one in force. */
export function HeldBox({ grade, held, feed, fam }: { grade: number; held: HeldCounts; feed: MoteFeed; fam?: MoteFamily }): JSX.Element {
  const unknown = held.known[grade] === null
  const max = Math.max(HELD_BOX_MAX, held.counts[grade])
  const name = fam === undefined ? '' : ` ${FAMILY_NAME[fam].toLowerCase()}s`
  const id = fam === undefined ? `mote-held-${String(grade)}` : `mote-held-${fam}-${String(grade)}`
  return (
    <DraftNumberField
      size="small"
      variant="outlined"
      value={held.counts[grade]}
      parse={wholeUpTo(max)}
      delayMs={200}
      onCommit={(n) => setMoteCalc((s) => typeCount(s, feed, fam === undefined ? grade : { fam, grade }, n))}
      title={unknown ? 'Not read from your Currencies window: counted as 0' : undefined}
      slotProps={{
        htmlInput: { min: 0, max, inputMode: 'numeric', 'aria-label': `${MOTE_GRADES[grade]}${name}, how many you hold`, 'data-testid': id }
      }}
      sx={{ width: 70, '& input::-webkit-inner-spin-button': { ml: 0.5 }, '& input': { textAlign: 'right', py: 0.5, pl: 0.75, pr: 0.75, color: unknown ? 'text.disabled' : undefined, fontVariantNumeric: 'tabular-nums' } }}
    />
  )
}

const NOT_READ = 'Not read yet. Open Storage > Currencies in the game and press Read screen, or type them.'

/** Where the counts are from, and the press that drops the typed ones. */
export function HeldFrom({ held, feed }: { held: { typed: boolean }; feed: MoteFeed }): JSX.Element {
  const read = feed.at === undefined ? NOT_READ : `From your Currencies window, ${formatDateTime(feed.at)}`
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="caption" sx={{ color: held.typed ? 'warning.main' : 'text.secondary' }} data-testid="mote-held-from">
        {held.typed ? 'Your own numbers, typed over' : read}
      </Typography>
      {held.typed && (
        <Button size="small" onClick={() => setMoteCalc((s) => putBackCounts(s))} title={read} data-testid="mote-held-put-back">
          Put back my counts
        </Button>
      )}
    </Stack>
  )
}

/** The boxes, a row a grade and a column a family: the grade says how far it takes an item, each box what one gives. The
 *  grades that stop at the item's level or below do nothing for it, so they are folded away, with the line that shows them. */
function HeldTable({ s, feed, cols }: { s: MoteCalcState; feed: MoteFeed; cols: readonly { fam: MoteFamily; head: string; held: HeldCounts; named: boolean }[] }): JSX.Element {
  const [open, setOpen] = useState(false)
  const { table } = feed
  const item = s.kind === 'item'
  const upTo = (g: number): number => (table === null ? 0 : Math.max(...cols.map((c) => table[c.fam][g].max)))
  const idle = item && table !== null ? MOTE_GRADES.filter((_g, g) => upTo(g) <= s.cur).length : 0
  const rows = MOTE_GRADES.map((name, g) => ({ name, g })).filter(({ g }) => open || idle === 0 || upTo(g) > s.cur)
  return (
    <Box>
      <Table size="small" sx={{ '& td, & th': { p: 0, pr: 0.5, py: 0.25, border: 0 }, '& td:first-of-type': { pr: 1.5 }, '& td:last-child': { pr: 0 }, '& th': { color: 'text.secondary', whiteSpace: 'nowrap' } }}>
        {rows.length > 0 && (
          <TableHead>
            <TableRow>
              <TableCell>Grade</TableCell>
              {cols.map((c) => (
                <TableCell key={c.fam}>{c.head}</TableCell>
              ))}
            </TableRow>
          </TableHead>
        )}
        <TableBody>
          {rows.map(({ name, g }) => (
            <TableRow key={name} data-testid="mote-grade-row">
              <TableCell>
                <Typography variant="body2" sx={{ lineHeight: 1.25 }}>
                  {name}
                </Typography>
                {item && table !== null && (
                  <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.2 }}>
                    {`up to +${String(upTo(g))}`}
                  </Typography>
                )}
              </TableCell>
              {cols.map((c) => (
                <TableCell key={c.fam} sx={{ whiteSpace: 'nowrap' }}>
                  <HeldBox grade={g} held={c.held} feed={feed} fam={c.named ? c.fam : undefined} />
                  {table !== null && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', ml: 0.5, lineHeight: '30px', fontVariantNumeric: 'tabular-nums' }}>
                      {plural(pointsOf(table, { item, fam: c.fam }, g), 'pt')}
                    </Typography>
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {idle > 0 && <FoldToggle label={`${open ? 'Hide' : 'Show'} ${plural(idle, 'grade')} that ${idle === 1 ? 'does' : 'do'} nothing past +${String(s.cur)}`} open={open} onToggle={() => setOpen(!open)} testId="mote-grades-idle" />}
    </Box>
  )
}

/** What the player holds of the family in force; of both, side by side, with Both picked. */
export function MoteHoldings(): JSX.Element {
  const s = useMoteCalc()
  const feed = useMoteFeed()
  const both = bothHeld(s, feed)
  const one = heldCounts(s, feed)
  const word = FAMILY_NAME[s.fam]
  return (
    <Box data-testid="mote-holdings">
      <Typography variant="subtitle2">{s.mix ? 'Motes and fragments you hold' : `${word}s you hold`}</Typography>
      <HeldFrom held={s.mix ? both : one} feed={feed} />
      {s.mix ? (
        <HeldTable
          key="both"
          s={s}
          feed={feed}
          cols={[
            { fam: 'm', head: 'Motes', held: both.m, named: true },
            { fam: 'f', head: 'Fragments', held: both.f, named: true }
          ]}
        />
      ) : (
        <HeldTable key={s.fam} s={s} feed={feed} cols={[{ fam: s.fam, head: `${word}s`, held: one, named: false }]} />
      )}
    </Box>
  )
}

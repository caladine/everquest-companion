// motes/MoteHoldings.tsx — what the player holds of one family: the Currencies section's own counts, a box a grade.
// With Both picked (issue #56) it is both families, each under its own name.
// Typing over one is a what-if kept in the calculator alone; one press puts the read counts back.

import type { JSX } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { MOTE_GRADES, type MoteFamily } from '@shared/moteCalc'
import { bothHeld, heldCounts, MOTE_COUNT_MAX, putBackCounts, typeCount, type HeldCounts, type MoteCalcState, type MoteFeed } from '@shared/moteCalcState'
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

/** One grade's box. `fam`: the family it is of, where that is not the one in force. */
export function HeldBox({ grade, held, feed, fam }: { grade: number; held: HeldCounts; feed: MoteFeed; fam?: MoteFamily }): JSX.Element {
  const unknown = held.known[grade] === null
  const name = fam === undefined ? '' : ` ${FAMILY_NAME[fam].toLowerCase()}s`
  const id = fam === undefined ? `mote-held-${String(grade)}` : `mote-held-${fam}-${String(grade)}`
  return (
    <DraftNumberField
      size="small"
      variant="outlined"
      value={held.counts[grade]}
      parse={wholeUpTo(MOTE_COUNT_MAX)}
      delayMs={200}
      onCommit={(n) => setMoteCalc((s) => typeCount(s, feed, fam === undefined ? grade : { fam, grade }, n))}
      title={unknown ? 'Not read from your Currencies window: counted as 0' : undefined}
      slotProps={{
        htmlInput: { min: 0, max: MOTE_COUNT_MAX, inputMode: 'numeric', 'aria-label': `${MOTE_GRADES[grade]}${name}, how many you hold`, 'data-testid': id }
      }}
      sx={{ width: 78, '& input': { textAlign: 'right', py: 0.5, color: unknown ? 'text.disabled' : undefined, fontVariantNumeric: 'tabular-nums' } }}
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

/** One family's ten boxes, two across beside the step table, more where the panel is wide. */
function HeldGrid({ held, feed, fam, named }: { held: HeldCounts; feed: MoteFeed; fam: MoteFamily; named: boolean }): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))', columnGap: 1.5, rowGap: 0.75, mt: 0.75 }}>
      {MOTE_GRADES.map((g, i) => (
        <Stack key={g} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="body2" title={g === 'Plain' ? `${FAMILY_NAME[fam]} of Potential` : undefined}>
            {g}
          </Typography>
          <HeldBox key={fam} grade={i} held={held} feed={feed} fam={named ? fam : undefined} />
        </Stack>
      ))}
    </Box>
  )
}

/** Both families' boxes, each under its own name, and one line for where they are from. */
function BothHoldings({ state, feed }: { state: MoteCalcState; feed: MoteFeed }): JSX.Element {
  const held = bothHeld(state, feed)
  return (
    <Box data-testid="mote-holdings">
      <Typography variant="subtitle2">Motes and fragments you hold</Typography>
      <HeldFrom held={held} feed={feed} />
      {(['m', 'f'] as const).map((fam) => (
        <Box key={fam} sx={{ mt: 1 }} data-testid={`mote-holdings-${fam}`}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{`${FAMILY_NAME[fam]}s`}</Typography>
          <HeldGrid held={held[fam]} feed={feed} fam={fam} named />
        </Box>
      ))}
    </Box>
  )
}

/** What the player holds of the family in force; of both with Both picked. */
export function MoteHoldings(): JSX.Element {
  const state = useMoteCalc()
  const feed = useMoteFeed()
  const held = heldCounts(state, feed)
  if (state.mix) return <BothHoldings state={state} feed={feed} />
  return (
    <Box data-testid="mote-holdings">
      <Typography variant="subtitle2">{`${FAMILY_NAME[state.fam]}s you hold`}</Typography>
      <HeldFrom held={held} feed={feed} />
      <HeldGrid held={held} feed={feed} fam={state.fam} named={false} />
    </Box>
  )
}

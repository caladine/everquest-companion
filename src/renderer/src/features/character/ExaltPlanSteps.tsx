// character/ExaltPlanSteps.tsx — the Exaltation cleanup's two answers to a player's own priorities
// (2026-12-17, a player relayed by the owner: "I'd say 'I would like these X different focus effects,
// take a look at what I have available, and tell me what to equip where'"; the owner: "take your
// best guess").
//
//   WANTED - pick focus families, searchable by name or by what they do ("spell damage", "mana"),
//            in the order that matters most. Stored per character (`exaltPrefs.useWantedFocus`).
//   STEPS  - the plan as an ordered list: each wanted family first (put, keep, or why not), then the
//            rest of the layout's moves, then what comes out. Long lists show a count and Show all.

import { useState, type JSX } from 'react'
import { Autocomplete, Box, Button, Chip, TextField, Typography } from '@mui/material'
import { ItemIcon } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import type { FocusFamilyOption, PlanStep } from './socketPlanSteps'

/** An item name with the app's item hover card. */
function Name({ children }: { children: string }): JSX.Element {
  return (
    <KnownItemTooltip name={children}>
      <Typography component="span" variant="body2" sx={{ textDecoration: 'underline dotted', textUnderlineOffset: 2 }}>
        <ItemIcon name={children} size={16} inline hold={false} sx={{ mr: 0.5 }} />
        {children}
      </Typography>
    </KnownItemTooltip>
  )
}

export interface WantedPickerProps {
  families: readonly FocusFamilyOption[]
  value: readonly string[]
  onChange: (next: string[]) => void
  disabled: boolean
}

/** The wanted focus families: a searchable multi-pick, the picks numbered in the order they count. */
export function WantedPicker({ families, value, onChange, disabled }: WantedPickerProps): JSX.Element {
  const byKey = new Map(families.map((f) => [f.key, f]))
  const nameOf = (k: string): string => byKey.get(k)?.name ?? k
  return (
    <Autocomplete
      multiple
      size="small"
      disabled={disabled}
      options={families.map((f) => f.key)}
      value={[...value]}
      onChange={(_e, v) => onChange(v)}
      getOptionLabel={(k) => {
        const f = byKey.get(k)
        return f === undefined ? k : f.does === '' ? f.name : `${f.name}: ${f.does}`
      }}
      renderValue={(picked, getTagProps) =>
        picked.map((k, index) => {
          const { key, ...tagProps } = getTagProps({ index })
          return <Chip key={key} size="small" label={`${String(index + 1)}. ${nameOf(k)}`} {...tagProps} data-testid="exalt-wanted-chip" />
        })
      }
      data-testid="exalt-wanted-picker"
      renderInput={(params) => (
        <TextField
          {...params}
          label="Wanted focus effects"
          placeholder={value.length === 0 ? 'None picked: the layout seats as many effects as it can' : 'Add another'}
        />
      )}
    />
  )
}

/** Where a socket is, as a step says it: "Earring of Bashing's Focus socket (Ear)". */
const socketWords = (s: { item: string; cellLabel: string; type: string }): string => `${s.item}'s ${s.type} socket (${s.cellLabel})`

const WHY: Record<Exclude<Extract<PlanStep, { kind: 'wantedMissing' }>['status'], 'none'>, string> = {
  benched: 'every socket it fits went to an effect you want more',
  noSeat: 'no socket on what you wear fits it',
  unusable: 'this character cannot use it, or it helps no class you play'
}

interface StepProps {
  step: PlanStep
  say: (effect: string) => string
  nameOf: (family: string) => string
  onFind: (family: string) => void
}

function WantedTag({ rank }: { rank: number | undefined }): JSX.Element | null {
  if (rank === undefined) return null
  return <Chip size="small" label={`Wanted ${String(rank)}`} color="primary" variant="outlined" sx={{ mr: 0.5, height: 18, fontSize: 11 }} />
}

function StepLine({ step, say, nameOf, onFind }: StepProps): JSX.Element {
  switch (step.kind) {
    case 'put':
      return (
        <>
          <WantedTag rank={step.wanted} />
          {'Put '}
          <Name>{step.gemName}</Name>
          {` (${say(step.effect)}, from ${step.from}) in ${socketWords(step)}`}
          {step.replaces === null ? null : (
            <>
              {', replacing '}
              <Name>{step.replaces}</Name>
            </>
          )}
        </>
      )
    case 'keep':
      return (
        <>
          <WantedTag rank={step.wanted} />
          {'Keep '}
          <Name>{step.gemName}</Name>
          {` (${say(step.effect)}) in ${socketWords(step)}: already there`}
        </>
      )
    case 'out':
      return (
        <>
          {'Take '}
          <Name>{step.gemName}</Name>
          {` (${step.effect}) out of ${socketWords(step)}: it is in ${step.movedTo} now`}
        </>
      )
    case 'wantedMissing':
      return (
        <>
          <WantedTag rank={step.wanted} />
          {step.status === 'none' ? `Wanted, you own none: ${nameOf(step.family)}` : null}
          {step.status !== 'none' && step.gemName !== undefined ? (
            <>
              {`Wanted, not placed: `}
              <Name>{step.gemName}</Name>
              {` (${say(step.effect ?? '')}) - ${WHY[step.status]}`}
            </>
          ) : null}
          <Button
            size="small"
            onClick={() => onFind(nameOf(step.family))}
            data-testid="exalt-wanted-find"
            sx={{ ml: 1, p: 0, minWidth: 0, textTransform: 'none', fontSize: 12, verticalAlign: 'baseline' }}
          >
            Find it in Exaltations
          </Button>
        </>
      )
  }
}

/** How many steps show before "Show all N". */
const FIRST_STEPS = 8

export interface PlanStepListProps {
  steps: readonly PlanStep[]
  say: (effect: string) => string
  nameOf: (family: string) => string
  onFind: (family: string) => void
}

/** The plan as numbered steps; a long plan shows its first steps, its count and Show all. */
export function PlanStepList({ steps, say, nameOf, onFind }: PlanStepListProps): JSX.Element | null {
  const [all, setAll] = useState(false)
  if (steps.length === 0) return null
  const shown = all ? steps : steps.slice(0, FIRST_STEPS)
  return (
    <Box data-testid="exalt-plan-steps">
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
        {`What to do, in order (${String(steps.length)})`}
      </Typography>
      <Box component="ol" sx={{ m: 0, pl: 3, '& > li': { mb: 0.25 } }}>
        {shown.map((s, i) => (
          <Typography component="li" variant="body2" key={i} sx={{ color: 'text.secondary' }} data-testid="exalt-plan-step" data-kind={s.kind}>
            <StepLine step={s} say={say} nameOf={nameOf} onFind={onFind} />
          </Typography>
        ))}
      </Box>
      {steps.length > FIRST_STEPS && (
        <Button size="small" onClick={() => setAll((a) => !a)} sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: 12 }} data-testid="exalt-plan-steps-all">
          {all ? 'Show the first ' + String(FIRST_STEPS) : `Show all ${String(steps.length)}`}
        </Button>
      )}
    </Box>
  )
}

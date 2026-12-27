// inventory/CleanupSettings.tsx — CLEANUP'S SETTINGS (fork #59): the tradeskill levels, what to show, and what to always
// keep. It offers only what the held items have (shared/cleanup/offers.ts), so no choice there does nothing.

import type { JSX, ReactNode } from 'react'
import { Box, FormControlLabel, Link, MenuItem, Paper, Switch, TextField, Typography } from '@mui/material'
import { CLASS_ABBRS, type ClassAbbr } from '@shared/classCombo'
import type { KeepSwitch } from '@shared/cleanup/choices'
import type { CleanupOffers } from '@shared/cleanup/offers'
import type { CleanKind } from '@shared/cleanup/view'
import type { Tradeskill } from '@shared/tradeskills'
import { classDisplayName } from '@shared/spellLevels'
import { ChipMultiSelect } from '../../components/ChipMultiSelect'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import type { CleanupChoices } from './cleanupStore'
import type { CleanupGear } from './useCleanupWorld'

const LEVELS = [50, 100, 150, 200, 250, 300] as const

function SkillLevel({ skill, count, log, choices }: { skill: Tradeskill; count: number; log: number | undefined; choices: CleanupChoices }): JSX.Element {
  const set = choices.rules.skills.get(skill)
  const own = typeof set === 'number' && !LEVELS.some((n) => n === set) ? [set] : []
  return (
    <TextField
      select
      size="small"
      label={`${skill} (${String(count)})`}
      value={set === undefined ? '' : String(set)}
      disabled={choices.blocked !== null}
      onChange={(e) => choices.setSkill(skill, e.target.value === '' ? null : e.target.value === 'no' ? 'no' : Number(e.target.value))}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true }, htmlInput: { 'data-testid': `cleanup-skill-${skill}` } }}
      sx={{ width: 170 }}
    >
      <MenuItem value="">{log === undefined ? 'Not known' : `${String(log)} (your log)`}</MenuItem>
      <MenuItem value="no">Not mine</MenuItem>
      {[...own, ...LEVELS].map((n) => (
        <MenuItem key={n} value={String(n)}>
          {n}
        </MenuItem>
      ))}
    </TextField>
  )
}

const KINDS: readonly { id: CleanKind; label: string }[] = [
  { id: 'quest', label: 'Quest' },
  { id: 'trade', label: 'Tradeskill' },
  { id: 'piece', label: 'Collection' },
  { id: 'gear', label: 'Gear' },
  { id: 'gem', label: 'Exaltation' },
  { id: 'none', label: 'No known use' }
]

export const kindLabel = (k: CleanKind): string => KINDS.find((x) => x.id === k)?.label ?? k

const KEEPS: readonly { id: KeepSwitch; label: string; note: string }[] = [
  { id: 'quests', label: 'Items for quests I have not done', note: 'Quests in your plan are kept anyway' },
  { id: 'trade', label: 'Tradeskill items', note: 'Whatever your level' },
  { id: 'raid', label: 'Raid drops', note: 'From raid targets and the raid planes' }
]

function KeepSwitches({ choices }: { choices: CleanupChoices }): JSX.Element {
  const { rules, toggle, blocked } = choices
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {KEEPS.map((k) => (
        <FormControlLabel
          key={k.id}
          control={<Switch checked={rules[k.id]} disabled={blocked !== null} onChange={() => toggle(`keep:${k.id}`)} slotProps={{ input: { 'aria-label': k.label } }} data-testid={`cleanup-keep-${k.id}`} />}
          label={
            <>
              <Typography variant="body2">{k.label}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {k.note}
              </Typography>
            </>
          }
          sx={{ mx: 0, gap: 0.5 }}
        />
      ))}
    </Box>
  )
}

/** Several of a closed list, each stored as `<kind>:<value>`. */
function KeepPicker({ kind, label, words, chosen, choices }: { kind: 'zone' | 'effect'; label: string; words: ReadonlyMap<string, string>; chosen: ReadonlySet<string>; choices: CleanupChoices }): JSX.Element {
  const value = [...chosen]
  const flip = (next: readonly string[]): void => {
    for (const v of [...next.filter((n) => !chosen.has(n)), ...value.filter((c) => !next.includes(c))]) choices.toggle(`${kind}:${v}`)
  }
  return <ChipMultiSelect options={[...new Set([...words.keys(), ...value])]} value={value} onChange={flip} label={label} optionLabel={(v) => words.get(v) ?? v} minWidth={240} testId={`cleanup-keep-${kind}`} />
}

function KeepFrom({ offers, choices, mine }: { offers: CleanupOffers; choices: CleanupChoices; mine: readonly ClassAbbr[] }): JSX.Element {
  const { rules, toggle, blocked } = choices
  const classes = [...rules.classes]
  const flip = (next: readonly ClassAbbr[]): void => {
    for (const c of [...next.filter((n) => !classes.includes(n)), ...classes.filter((x) => !next.includes(x))]) toggle(`class:${c}`)
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, minWidth: 0 }}>
      <FilterChips label="Keep items from an expansion">
        {offers.eras.map((e) => (
          <FilterChip key={e.era} label={e.label} count={e.count} on={rules.eras.has(e.era)} disabled={blocked !== null} title={`Keep everything from ${e.label}`} testId={`cleanup-era-${e.era}`} onChange={() => toggle(`era:${e.era}`)} />
        ))}
      </FilterChips>
      <KeepPicker kind="zone" label="Items from a zone" words={offers.zones} chosen={rules.zones} choices={choices} />
      <KeepPicker kind="effect" label="Items with an exaltation" words={offers.effects} chosen={rules.effects} choices={choices} />
      <ChipMultiSelect options={CLASS_ABBRS.filter((c) => !mine.includes(c))} value={classes} onChange={flip} label="Gear for another class" optionLabel={classDisplayName} minWidth={240} testId="cleanup-keep-class" />
    </Box>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  )
}

/** What gear is measured by: the Best in slot tab's own choices, changed there. */
function GearLine({ gear, onOpenBis }: { gear: CleanupGear; onOpenBis: () => void }): JSX.Element {
  const lists = gear.setups.length - 1
  const words =
    gear.classes.length === 0
      ? 'Your classes are not known, so no gear is called safe.'
      : `Gear is judged by Best in slot: ${gear.classes.join(' / ')}, level ${String(gear.prefs.level)}, your stat tiers${lists === 0 ? '' : ` and your ${String(lists)} saved ${lists === 1 ? 'list' : 'lists'}`}.`
  return (
    <Typography variant="caption" data-testid="cleanup-gear-line" sx={{ color: 'text.secondary' }}>
      {words}{' '}
      <Link component="button" type="button" variant="caption" onClick={onOpenBis} data-testid="cleanup-open-bis">
        {gear.classes.length === 0 ? 'Set them' : 'Change'}
      </Link>
    </Typography>
  )
}

export interface CleanupSettingsProps {
  choices: CleanupChoices
  offers: CleanupOffers
  gear: CleanupGear
  kind: CleanKind | null
  onKind: (k: CleanKind | null) => void
  onOpenBis: () => void
}

export function CleanupSettings({ choices, offers, gear, kind, onKind, onOpenBis }: CleanupSettingsProps): JSX.Element {
  return (
    <Paper variant="outlined" data-testid="cleanup-settings" sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {offers.skills.length > 0 && (
        <Section title="Your tradeskill levels">
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            {offers.skills.map((s) => (
              <SkillLevel key={s.skill} {...s} choices={choices} />
            ))}
          </Box>
        </Section>
      )}
      <Section title="Show only">
        <FilterChips label="Show only">
          <FilterChip label="All" on={kind === null} onChange={() => onKind(null)} testId="cleanup-kind-all" />
          {KINDS.map((k) => (
            <FilterChip key={k.id} label={k.label} on={kind === k.id} onChange={(on) => onKind(on ? k.id : null)} testId={`cleanup-kind-${k.id}`} />
          ))}
        </FilterChips>
      </Section>
      <Section title="Always keep">
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 2 }}>
          <KeepSwitches choices={choices} />
          <KeepFrom offers={offers} choices={choices} mine={gear.classes} />
        </Box>
      </Section>
      <GearLine gear={gear} onOpenBis={onOpenBis} />
    </Paper>
  )
}

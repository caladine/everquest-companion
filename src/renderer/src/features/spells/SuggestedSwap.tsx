// spells/SuggestedSwap.tsx - PUT YOUR OWN SPELL IN A SUGGESTED GEM, AND TAKE IT BACK (fork #57).
//
// The Suggested pane's side of the picks: Swap on a gem opens a search over the spells the classes can
// cast, the gem's own job first; a swapped gem names the spell it stands in for, says what it does not
// stack with, and has Undo; a pick that cannot stand is named above the list with why and Remove. The
// rules are in src/shared/spellSetOverrides.ts, the store in spellPicksStore.ts.

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Autocomplete, Box, Button, Chip, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { UnlockSpell } from '@shared/levelUnlocks'
import { contestText, ignoredPickText, pickChoices, type IgnoredPick, type PickChoice } from '@shared/spellSetOverrides'
import type { SuggestPaneKind, SuggestedGem } from '@shared/spellSetSuggest'
import { TINY_CHIP } from './LoadoutRows'
import SpellIcon from './SpellIcon'
import { useSpellPicks } from './spellPicksStore'

/** What a swap is asked of: the set on screen and the spells its classes can cast. */
export interface SwapSet {
  kind: SuggestPaneKind
  names: readonly string[]
  spells: readonly UnlockSpell[]
  classes: readonly ClassAbbr[]
  level: number
}

/** A row's small text button: the list has one a gem, so it takes no more room than its word. */
const ROW_BUTTON = { minWidth: 0, px: 0.75, py: 0.25, flexShrink: 0 } as const

/** The search over the spells the classes can cast. Mounted only while open: the list is worked out on the click. */
function SwapPicker({ gem, set, onPick, onClose }: { gem: SuggestedGem; set: SwapSet; onPick: (name: string) => void; onClose: () => void }): JSX.Element {
  const choices = useMemo(() => pickChoices(set.spells, set, gem.name, set.names), [set, gem.name])
  return (
    <Autocomplete
      size="small"
      autoHighlight
      openOnFocus
      options={choices}
      value={null}
      groupBy={(c) => (c.same ? `Same job: ${c.job}` : 'Other spells')}
      getOptionLabel={(c) => c.name}
      getOptionDisabled={(c) => c.inSet}
      onChange={(_e, c) => {
        if (c !== null) onPick(c.name)
      }}
      onClose={(_e, reason) => {
        if (reason === 'escape') onClose()
      }}
      renderOption={(props, c: PickChoice) => {
        const { key, ...rest } = props
        return (
          <li key={key} {...rest} data-testid="spell-suggest-pick-option" data-spell={c.name}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
              <SpellIcon iconId={c.iconId} />
              <Typography variant="body2">{c.name}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {`L${String(c.level)}${c.same ? '' : ` · ${c.job}`}${c.inSet ? ' · in this set' : ''}`}
              </Typography>
            </Stack>
          </li>
        )
      }}
      noOptionsText="No spell matches."
      sx={{ width: 340, maxWidth: '100%' }}
      renderInput={(params) => (
        <TextField
          {...params}
          autoFocus
          label={`In place of ${gem.pickedOver ?? gem.name}`}
          placeholder="Find a spell"
          slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'data-testid': 'spell-suggest-pick-input' } }}
        />
      )}
    />
  )
}

/** On a swapped gem: the spell it stands in for, and what it does not stack with. */
export function SwapNotes({ gem }: { gem: SuggestedGem }): JSX.Element {
  const stack = contestText(gem)
  return (
    <>
      {gem.pickedOver !== undefined && (
        <Chip size="small" color="primary" variant="outlined" label={`yours, not ${gem.pickedOver}`} data-testid="spell-suggest-picked" sx={TINY_CHIP} />
      )}
      {stack !== '' && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-contest">
          {stack}
        </Typography>
      )}
    </>
  )
}

/** A gem's row with Swap (and Undo on a swapped one) at its right edge, and the search under it while open. */
export function GemSwap({ gem, set, children }: { gem: SuggestedGem; set: SwapSet; children: ReactNode }): JSX.Element {
  const picks = useSpellPicks()
  const [open, setOpen] = useState(false)
  const out = gem.pickedOver ?? gem.name
  return (
    <Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>{children}</Box>
        {gem.pickedOver !== undefined && (
          <Button size="small" sx={ROW_BUTTON} aria-label={`Undo: back to ${gem.pickedOver}`} data-testid="spell-suggest-undo" onClick={() => picks.undo(set.kind, out)}>
            Undo
          </Button>
        )}
        <Button size="small" sx={ROW_BUTTON} disabled={picks.blocked !== null} aria-expanded={open} aria-label={`Swap ${gem.name}`} data-testid="spell-suggest-pick" onClick={() => setOpen(!open)}>
          {open ? 'Cancel' : 'Swap'}
        </Button>
      </Stack>
      {open && (
        <Box sx={{ pl: 4, py: 0.5 }}>
          <SwapPicker
            gem={gem}
            set={set}
            onClose={() => setOpen(false)}
            onPick={(name) => {
              setOpen(false)
              picks.pick(set.kind, out, name)
            }}
          />
        </Box>
      )}
    </Box>
  )
}

/** The picks that do not stand for these classes and level, each with why. They are kept until removed. */
export function IgnoredPicks({ kind, ignored }: { kind: SuggestPaneKind; ignored: readonly IgnoredPick[] }): JSX.Element | null {
  const picks = useSpellPicks()
  if (ignored.length === 0) return null
  return (
    <Box data-testid="spell-suggest-ignored">
      {ignored.map((p) => (
        <Stack key={p.key} direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="caption" sx={{ color: 'warning.main' }}>
            {ignoredPickText(p)}
          </Typography>
          <Button size="small" color="warning" sx={ROW_BUTTON} aria-label={`Remove your pick ${p.in}`} data-testid="spell-suggest-ignored-remove" onClick={() => picks.undo(kind, p.key)}>
            Remove
          </Button>
        </Stack>
      ))}
    </Box>
  )
}

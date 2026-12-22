// BuffAllowCheck — ONE checkbox, and it is the same checkbox everywhere (JOS-168).
//
// The owner asked for two places to check a spell: on the CARD for a buff or debuff that is
// currently up, and on a ROW of the searchable per-class stats tables — "a spell's box on a mob's
// card and on your own card is the same box". So there is one component, it keys on the SPELL LINE
// (`timerNameKey` — rank-stripped and case-folded, the same fold every timer row id already uses),
// and both surfaces render it. A second copy would be two boxes for one fact.
//
// IT DOES NOT TAKE THE PREFERENCE AS A PROP. `useBuffAllow` publishes ONE value per window through
// `useSyncExternalStore`, so every box in the tab reads the same object and moves in the same
// commit; drilling it through the card grid and the table body instead would be the same value
// arriving by two routes with a chance to disagree for a frame.
//
// IT EXISTS ONLY IN OPT-IN MODE (owner ruling 2026-08-17: "'only track' should enable the
// checkboxes, when its disabled there shouldn't be any checkboxes. so its opt-in, or no choice.").
// With the mode off this component renders NOTHING — every surface that mounts it gets the same
// answer from the same place, so no caller has to ask the mode itself. On, the box starts unchecked
// and checking ALLOWS; what it shows is "does this draw on the timer windows" (`buffAllowAllowed`).

import type { JSX } from 'react'
import { Checkbox, IconButton } from '@mui/material'
import PushPinIcon from '@mui/icons-material/PushPin'
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined'
import { timerNameKey } from '@shared/buffTimers'
import { buffAllowAllowed } from '@shared/buffAllow'
import { expectedLines } from '@shared/buffExpect'
import { characterKey } from '@shared/characterAliases'
import { useBuffAllow } from './useBuffAllow'
import { Tooltip } from '../../lib/Tooltip'
import { useActiveCharacter } from '../../lib/activeAliases'

/**
 * BUFFS I EXPECT (queue item 8, shared/buffExpect.ts): beside a CHECKED box while "Show checked buffs when missing" is
 * on, a pin that marks the line as one THIS character expects. With any pin, the character's missing reminders are its
 * pinned lines only; with none, every checked buff, as before. Nothing without a character or with the option off.
 */
function ExpectPin({ spell, line, dense }: { spell: string; line: string; dense: boolean }): JSX.Element | null {
  const { prefs, setExpect } = useBuffAllow(window.eq)
  const active = useActiveCharacter()
  if (active === null || prefs.showMissing !== true) return null
  const character = characterKey(active)
  const on = expectedLines(prefs.expect, character)?.has(line) === true
  const tip = on ? `${active.name} expects it: red in the Buffs overlay when missing` : `Pin: ${active.name} expects it (with any pin, only pinned buffs show missing)`
  return (
    <Tooltip title={tip}>
      <IconButton
        size="small"
        data-testid="buff-expect-pin"
        data-line={line}
        data-on={on ? 'true' : 'false'}
        aria-label={`${on ? 'Unpin' : 'Pin'} ${spell} as a buff ${active.name} expects`}
        onClick={() => setExpect(character, line, !on)}
        sx={{ p: dense ? 0.125 : 0.25, color: on ? 'warning.main' : 'text.disabled' }}
      >
        {on ? <PushPinIcon sx={{ fontSize: 14 }} /> : <PushPinOutlinedIcon sx={{ fontSize: 14 }} />}
      </IconButton>
    </Tooltip>
  )
}

/**
 * The box for one spell.
 *
 * `dense` is the stats-table variant: the same control at table-row scale, because a durations row
 * is 20px tall and a card header is not.
 */
export function BuffAllowCheck({ spell, dense = false }: { spell: string; dense?: boolean }): JSX.Element | null {
  const { prefs, setLine } = useBuffAllow(window.eq)
  if (!prefs.optIn) return null
  const key = timerNameKey(spell)
  const checked = buffAllowAllowed(prefs, key)
  // ONE CLAUSE, NAMING THE CONTROL (AGENTS.md's tooltip diet): what the box does, not how the
  // filter works and not a caveat about the mode.
  return (
    <>
      <Tooltip title={checked ? 'Showing on the overlay' : 'Hidden from the overlay'}>
        <Checkbox
          size="small"
          checked={checked}
          data-testid="buff-allow-check"
          data-line={key}
          data-checked={checked ? 'true' : 'false'}
          slotProps={{ input: { 'aria-label': `Track ${spell} on the overlay` } }}
          onChange={(e) => {
            setLine(key, e.target.checked)
          }}
          sx={{ p: dense ? 0.25 : 0.5, mr: dense ? 0 : -0.5 }}
        />
      </Tooltip>
      {checked && <ExpectPin spell={spell} line={key} dense={dense} />}
    </>
  )
}

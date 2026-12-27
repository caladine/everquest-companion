// maps/PackClassMenu.tsx — "Only for: Monk": the class limit of a kind of NPC on the in-game maps (Cartographer; owner,
// 2026-12-27: "they want the monk quest npcs only"). The player's own classes, when the log tells them, are one press on
// a chip beside it, as on the Quests tab; the menu lists every class, several at once.

import { useState, type JSX } from 'react'
import { Box, Chip, Menu } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import type { ClassAbbr } from '@shared/classCombo'
import { QUEST_CLASS_OPTIONS } from '../../../../shared/quests/questBrowse'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import { PickerOption } from '../../components/PickerOption'

const nameOf = (c: ClassAbbr): string => QUEST_CLASS_OPTIONS.find((o) => o.abbr === c)?.name ?? c
export const classNames = (classes: readonly ClassAbbr[], and = 'and'): string => {
  const names = classes.map(nameOf)
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`
}

export interface PackClassMenuProps {
  /** what is limited: "quest NPCs" */
  what: string
  picked: readonly ClassAbbr[]
  onPick: (classes: ClassAbbr[]) => void
  /** the player's own classes; none when the log has not told them */
  mine: readonly ClassAbbr[]
  testId: string
}

export function PackClassMenu({ what, picked, onPick, mine, testId }: PackClassMenuProps): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const some = picked.length > 0
  const isMine = mine.length > 0 && mine.length === picked.length && mine.every((c) => picked.includes(c))
  const toggle = (c: ClassAbbr): void => onPick(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c])
  return (
    <FilterChips label={`Classes of ${what}`}>
      <Chip
        size="small"
        variant="outlined"
        color={some ? 'secondary' : 'default'}
        data-testid={testId}
        data-classes={picked.join(' ')}
        title={`Shows only the ${what} of the classes you pick`}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(e) => setAnchor(e.currentTarget)}
        label={
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
            {some ? `Only for: ${classNames(picked)}` : 'For: any class'}
            <ArrowDropDownIcon sx={{ fontSize: 18, mr: -0.75 }} />
          </Box>
        }
      />
      {mine.length > 0 && <FilterChip label={`My classes (${mine.join(' ')})`} on={isMine} onChange={(on) => onPick(on ? [...mine] : [])} testId={`${testId}-mine`} />}
      <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)} slotProps={{ list: { dense: true }, paper: { sx: { maxHeight: 420 } } }}>
        <PickerOption testId={`${testId}-any`} checked={!some} label="Any class" onClick={() => onPick([])} />
        {QUEST_CLASS_OPTIONS.map(({ abbr, name }) => (
          <PickerOption key={abbr} testId={`${testId}-${abbr}`} checked={picked.includes(abbr)} label={name} onClick={() => toggle(abbr)} />
        ))}
      </Menu>
    </FilterChips>
  )
}

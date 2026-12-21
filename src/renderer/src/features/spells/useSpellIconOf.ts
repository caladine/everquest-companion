// spells/useSpellIconOf.ts — a spell's gem icon id by name, for a surface that holds names only (the
// Buffs tab). The index is `shared/spellIconIndex.ts`; the data is the level-unlock pull the Spells tab
// already makes (`useLevelUnlocks`, one IPC per session however many callers), so a caller adds no IPC.
//
// One index per dataset, shared by every caller (a WeakMap on the spells array), so the Buffs tab's
// active cards, durations tables and conflicts table build it once between them.

import { useMemo } from 'react'
import { spellIconIndex, type SpellIconOf } from '@shared/spellIconIndex'
import type { UnlockSpell } from '@shared/levelUnlocks'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'

const INDEXES = new WeakMap<readonly UnlockSpell[], SpellIconOf>()

export function useSpellIconOf(): SpellIconOf {
  const data = useLevelUnlocks()
  return useMemo(() => {
    const held = INDEXES.get(data.spells)
    if (held) return held
    const made = spellIconIndex(data)
    INDEXES.set(data.spells, made)
    return made
  }, [data])
}

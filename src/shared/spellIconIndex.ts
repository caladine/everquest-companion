// shared/spellIconIndex.ts — a spell's gem icon id by its NAME, for a surface that knows a spell only by
// the name it prints (the Buffs tab: owner, 2026-12-21, "add the spell icons to the buffs page").
//
// THE SAME SOURCE AS THE SPELLS TAB. The icon ids ride the level-unlock dataset (`UnlockSpell.iconId`,
// read off the player's own spells_us.txt in main), which the renderer already pulls once per session
// (`useLevelUnlocks`). This only indexes that list by name; no new IPC and no new data. A name the
// dataset does not place (a potion, an item click, a mob's own spell) has no id, and `SpellIcon` then
// draws its empty box of the same size.
//
// THE MATCH: the exact name first (folded: trimmed, apostrophes dropped, lowercase), then the rank-less
// key every timer row already uses (`spellCanonKey`), so `Stoicism IV` finds `Stoicism`. The first row
// in the list wins a key, and the withdrawn spells come after the live ones.

import type { LevelUnlockData } from './levelUnlocks'
import { foldName, spellCanonKey } from './spellKey'

/** A spell's icon id by name, or undefined when no row states one. */
export type SpellIconOf = (name: string) => number | undefined

/** The index over one dataset. Pure: the renderer hook (`features/spells/useSpellIconOf.ts`) holds one per dataset. */
export function spellIconIndex(data: Pick<LevelUnlockData, 'spells' | 'withdrawn'>): SpellIconOf {
  const exact = new Map<string, number>()
  const canon = new Map<string, number>()
  for (const s of [...data.spells, ...(data.withdrawn ?? [])]) {
    if (s.iconId === undefined) continue
    const f = foldName(s.name)
    if (!exact.has(f)) exact.set(f, s.iconId)
    const k = spellCanonKey(s.name)
    if (!canon.has(k)) canon.set(k, s.iconId)
  }
  return (name) => exact.get(foldName(name)) ?? canon.get(spellCanonKey(name))
}

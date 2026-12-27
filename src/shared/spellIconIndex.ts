// shared/spellIconIndex.ts — a spell's gem icon id by its NAME, for a surface that knows a spell only by
// the name it prints (the Buffs tab: owner, 2026-12-21, "add the spell icons to the buffs page"; the
// buff timer overlay the same day).
//
// THE SAME SOURCE AS THE SPELLS TAB. The icon ids ride the level-unlock dataset (`UnlockSpell.iconId`,
// read off the player's own spells_us.txt in main). A name the dataset does not place (a potion, an
// item click, a mob's own spell) has no id, and the icon then draws its empty box of the same size.
//
// THE MATCH: the exact name first (folded: trimmed, apostrophes dropped, lowercase), then the rank-less
// key every timer row already uses (`spellCanonKey`), so `Stoicism IV` finds `Stoicism`. The first row
// in the list wins a key, and the withdrawn spells come after the live ones.
//
// TWO WAYS IN, ONE RULE (owner, 2026-12-21, "slimmer and smarter and more efficient for performance and
// space"). The main window holds the whole dataset already and indexes it (`spellIconIndex`). An
// overlay holds nothing, so main sends it the SLIM TABLE instead (`spellIconTable`, built once in main,
// `spells:iconTable`): only the rows that carry an icon id AND win at least one key, as two parallel
// arrays, which the overlay indexes with `spellIconLookup`. Both paths fold through `keep` below, so
// the table answers every name exactly as the full dataset does (tests/spellIconIndex.test.mts).

import type { LevelUnlockData } from './levelUnlocks'
import { foldName, spellCanonKey } from './spellKey'

/** A spell's icon id by name, or undefined when no row states one. */
export type SpellIconOf = (name: string) => number | undefined

/** The rows that can answer an icon lookup, in list order: `names[i]` draws icon `ids[i]`. */
export interface SpellIconTable {
  names: string[]
  ids: number[]
}

export const EMPTY_SPELL_ICON_TABLE: SpellIconTable = { names: [], ids: [] }

/**
 * A name the dataset does not place, drawn with the icon of one it does. The dataset holds spells a class
 * can scribe; the Echo is only ever put on a mob by the Dirge, and the client gives both the same icon.
 */
const SAME_ICON_AS = new Map([[spellCanonKey("Denon's Desperate Echo"), spellCanonKey("Denon's Desperate Dirge")]])

interface Keys {
  exact: Map<string, number>
  canon: Map<string, number>
}

/** THE RULE: a row takes each of its two keys that no earlier row took. True when it took either. */
function keep(keys: Keys, name: string, id: number): boolean {
  const f = foldName(name)
  const k = spellCanonKey(name)
  const took = !keys.exact.has(f) || !keys.canon.has(k)
  if (!keys.exact.has(f)) keys.exact.set(f, id)
  if (!keys.canon.has(k)) keys.canon.set(k, id)
  return took
}

/** The slim table over one dataset: icon rows only, and a row only when it wins a key. Pure. */
export function spellIconTable(data: Pick<LevelUnlockData, 'spells' | 'withdrawn'>): SpellIconTable {
  const keys: Keys = { exact: new Map(), canon: new Map() }
  const names: string[] = []
  const ids: number[] = []
  for (const s of [...data.spells, ...(data.withdrawn ?? [])]) {
    if (s.iconId === undefined || !keep(keys, s.name, s.iconId)) continue
    names.push(s.name)
    ids.push(s.iconId)
  }
  return { names, ids }
}

/** The lookup over a slim table (the overlay's; main built the table). */
export function spellIconLookup(table: SpellIconTable): SpellIconOf {
  const keys: Keys = { exact: new Map(), canon: new Map() }
  const n = Math.min(table.names.length, table.ids.length)
  for (let i = 0; i < n; i++) keep(keys, table.names[i], table.ids[i])
  const byCanon = (k: string): number | undefined => keys.canon.get(k) ?? keys.canon.get(SAME_ICON_AS.get(k) ?? k)
  return (name) => keys.exact.get(foldName(name)) ?? byCanon(spellCanonKey(name))
}

/** The index over one dataset. Pure: the renderer hook (`features/spells/useSpellIconOf.ts`) holds one per dataset. */
export function spellIconIndex(data: Pick<LevelUnlockData, 'spells' | 'withdrawn'>): SpellIconOf {
  return spellIconLookup(spellIconTable(data))
}

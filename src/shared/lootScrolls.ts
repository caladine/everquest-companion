// shared/lootScrolls.ts — a loot list's spell scrolls, taken out of the list and ordered by the level you can
// learn them (plan W9, queue item 6, owner 2026-12-22: "Queue it all and do it all"). A scroll is an item named
// `Spell: <spell>` or `Song: <song>` (`scrollSpellName`); its classes and levels are the spell DB's, as the level
// unlock data states them (shared/levelUnlocks.ts `UnlockSpell.at`, rank-lowered by the caller where it reads them).
//
// Order: the scrolls one of YOUR classes can learn, by that level (your lowest class level for it), then the rest,
// by the lowest level any class learns them; a scroll the DB places for no class goes last. Pure, node-tested
// (tests/lootScrolls.test.mts). The fold every surface draws is components/SpellScrollsFold.tsx.

import type { ClassAbbr } from './classCombo'
import { scrollSpellName } from './scrollSpell'
import { foldName } from './spellKey'
import type { SpellClassLevel } from './spellLevels'

/** One scroll on a loot list: the caller's row, the spell it teaches, and the level it is ordered by. */
export interface LootScroll<T> {
  row: T
  spell: string
  /** The class and level the row is ordered by: one of yours for `mine`, the lowest of any for `others`; null when the DB places it for no class. */
  at: SpellClassLevel | null
  /** Every class and level the DB states for it. */
  all: readonly SpellClassLevel[]
}

export interface ScrollSplit<T> {
  /** the list without its scrolls, in its own order */
  rest: T[]
  /** scrolls one of your classes learns, by your level */
  mine: LootScroll<T>[]
  /** the other scrolls, by the lowest level any class learns them */
  others: LootScroll<T>[]
}

/** The lowest level among `pairs` (of `only` when given), the class with it; null for none. */
function lowest(pairs: readonly SpellClassLevel[], only?: ReadonlySet<ClassAbbr>): SpellClassLevel | null {
  let best: SpellClassLevel | null = null
  for (const p of pairs) if ((only === undefined || only.has(p.cls)) && (best === null || p.level < best.level)) best = p
  return best
}

function byLevel<T>(a: LootScroll<T>, b: LootScroll<T>): number {
  const la = a.at?.level ?? Number.POSITIVE_INFINITY
  const lb = b.at?.level ?? Number.POSITIVE_INFINITY
  return la !== lb ? la - lb : a.spell.localeCompare(b.spell)
}

/**
 * Split a loot list into its spell scrolls and the rest. `levelsOf` answers a spell's (class, level) pairs by its
 * folded name (`spellLevelIndex`), undefined for a spell it does not know; `mine` is the player's classes.
 */
export function splitSpellScrolls<T>(
  rows: readonly T[],
  nameOf: (row: T) => string,
  levelsOf: (spell: string) => readonly SpellClassLevel[] | undefined,
  mine: readonly ClassAbbr[]
): ScrollSplit<T> {
  const own = new Set(mine)
  const out: ScrollSplit<T> = { rest: [], mine: [], others: [] }
  for (const row of rows) {
    const spell = scrollSpellName(nameOf(row))
    if (spell === undefined) {
      out.rest.push(row)
      continue
    }
    const all = levelsOf(spell) ?? []
    const yours = lowest(all, own)
    if (yours !== null) out.mine.push({ row, spell, at: yours, all })
    else out.others.push({ row, spell, at: lowest(all), all })
  }
  out.mine.sort(byLevel)
  out.others.sort(byLevel)
  return out
}

/** A lookup of each spell's (class, level) pairs by folded name, from the level unlock data's spells. */
export function spellLevelIndex(spells: readonly { name: string; at: readonly SpellClassLevel[] }[]): (spell: string) => readonly SpellClassLevel[] | undefined {
  const map = new Map<string, readonly SpellClassLevel[]>()
  for (const s of spells) if (!map.has(foldName(s.name))) map.set(foldName(s.name), s.at)
  return (spell) => map.get(foldName(spell))
}

/** `CLR 12`; `?` when the DB places the spell for no class. */
export function scrollLevelText(at: SpellClassLevel | null): string {
  return at === null ? '?' : `${at.cls} ${String(at.level)}`
}

/**
 * The fold's one line, closed: `3 for you, levels 12 to 24` / `1 for you, level 8` / `none for your classes`; empty
 * when your classes are not known yet (`known` false), so nothing is claimed about them.
 */
export function scrollSummary(split: Pick<ScrollSplit<unknown>, 'mine'>, known = true): string {
  const n = split.mine.length
  if (!known) return ''
  if (n === 0) return 'none for your classes'
  const levels = split.mine.map((s) => s.at?.level ?? 0)
  const lo = Math.min(...levels)
  const hi = Math.max(...levels)
  return `${String(n)} for you, ${lo === hi ? `level ${String(lo)}` : `levels ${String(lo)} to ${String(hi)}`}`
}

/** The scroll's other classes and levels, for the hover: `Also CLR 4, DRU 4`; empty when it has none. */
export function scrollOtherLevels(s: Pick<LootScroll<unknown>, 'at' | 'all'>): string {
  const rest = s.all.filter((p) => p !== s.at)
  return rest.length === 0 ? '' : `Also ${rest.map(scrollLevelText).join(', ')}`
}

/** One spell's classes and levels, as the Zone & loot overlay's slim answer carries it (`spells:scrollLevels`). */
export interface ScrollLevelRow {
  name: string
  at: readonly SpellClassLevel[]
}

/** At most this many names one ask carries: a zone's scrolls are a few dozen. */
export const SCROLL_LEVELS_MAX = 500

type LevelSpells = readonly { name: string; at: readonly SpellClassLevel[] }[]

const INDEXES = new WeakMap<object, (spell: string) => readonly SpellClassLevel[] | undefined>()

/**
 * The classes and levels of the spells `names` asks for, out of the level unlock data's spells and withdrawn spells
 * (the main window's `useScrollLookup` reads the same two): the overlay's answer, a few rows where the dataset is about 0.9 MB (owner
 * Q30, 2026-12-22: "Go with your recommendations for as many as you can"). `names` crosses a process boundary, so
 * anything that is not a list of short strings asks for nothing; a spell the data does not know is left out. The
 * index is built once per dataset object.
 */
export function scrollLevelsFor(data: { spells: LevelSpells; withdrawn?: LevelSpells }, names: unknown): ScrollLevelRow[] {
  if (!Array.isArray(names)) return []
  let levelsOf = INDEXES.get(data)
  if (levelsOf === undefined) {
    levelsOf = spellLevelIndex([...data.spells, ...(data.withdrawn ?? [])])
    INDEXES.set(data, levelsOf)
  }
  const out: ScrollLevelRow[] = []
  const seen = new Set<string>()
  for (const n of names.slice(0, SCROLL_LEVELS_MAX)) {
    if (typeof n !== 'string' || n.length > 200) continue
    const k = foldName(n)
    if (k === '' || seen.has(k)) continue
    seen.add(k)
    const at = levelsOf(n)
    if (at !== undefined) out.push({ name: n, at })
  }
  return out
}

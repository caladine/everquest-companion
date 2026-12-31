// spellSetPairing.ts - A SAVED SET BESIDE THE SUGGESTED ONE, SPELL BY SPELL (fork #13).
//
// Split from spellSetSuggest.ts on 2026-12-30 at its size ceiling: that file works a suggestion out, this one lays a saved
// set beside it. Which older rung a newer one replaces is still `compareSavedSet`'s answer.
//
// Pure. Tests: tests/spellSetSuggest.test.mts, tests/spellSetSwaps.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { parseSpellRank, spellLineKey } from './spellLines'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { fold } from './spellSetRankHints'
import { compareSavedSet, type OlderGem } from './spellSetSuggest'
import { spellSetRows, type SpellSetFiles } from './spellSetsFile'

// =================================================================================================
// A SAVED SET BESIDE THE SUGGESTION
// =================================================================================================
//
// Owner, 2026-11-30: "yes compare set vs suggested (the positioning doesn't matter). so if you have
// spell A, spell C, spell B, spell K and the suggestion is spell B, spell C, Spell K, Spell D it
// should try to put the same spells across from each other or something, and dim them or something
// so they are more obvious which ones are different". Gem order is ignored; spells are matched.

/**
 * One row of the side by side. `same`: the spell is in both. `older`: your gem is an older rung of
 * the suggested gem's line (upgrade to it). `yours`: only in your set. `suggested`: only in the
 * suggestion.
 */
export type SpellSetPairKind = 'same' | 'older' | 'yours' | 'suggested'

export interface SpellSetPair<G> {
  kind: SpellSetPairKind
  /** Your gem, as the file names it; absent on a `suggested` row. */
  saved?: string
  /** The suggested gem; absent on a `yours` row. */
  suggested?: G
  /**
   * The newer rung that replaces your gem at this level (`compareSavedSet`): on an `older` row the
   * suggested gem itself; on a `yours` row a rung the suggestion did not pick.
   */
  older?: OlderGem
}

export interface SpellSetPairing<G> {
  /** Matched rows first (same, then older rungs, in suggestion order), then yours, then suggested. */
  pairs: SpellSetPair<G>[]
  /** Rows matched across: `same` plus `older`. */
  matched: number
  /** Of those, older rungs. */
  older: number
  yours: number
  suggested: number
  /** Gems in the suggestion. */
  total: number
}

const APOSTROPHES = /[`'’]/g
/** A name as the same spell: case, outer spaces and apostrophes folded (rank suffix kept). */
const sameKey = (name: string): string => fold(name.trim().replace(APOSTROPHES, ''))

/**
 * Pair a saved set's gems with the suggestion's, the same spell across from each other. Matched in
 * three passes, each over what the earlier ones left: (1) the same spell, case and apostrophes
 * folded; (2) an older rung `compareSavedSet` finds whose newer rung is a suggested gem; (3) the same
 * name once a rank suffix ("Clarity II") is folded: an older row when your rank is the lower, else
 * the same. A suggested gem is paired at most once, so of two older rungs of one line only the first
 * is matched and the other is yours alone, still naming its newer rung.
 */
export function pairSavedWithSuggested<G extends { name: string; level: number }>(
  saved: readonly string[],
  suggested: readonly G[],
  spells: readonly UnlockSpell[],
  at: { classes: readonly ClassAbbr[]; level: number; cap?: number; ranks?: ObservedSpellRanksSnap | null }
): SpellSetPairing<G> {
  const olderOf = new Map(compareSavedSet(saved, spells, at).older.map((o) => [fold(o.have), o] as const))
  const mate = new Array<number>(saved.length).fill(-1)
  const kindOf = new Array<SpellSetPairKind>(saved.length).fill('yours')
  const taken = new Set<number>()
  const claim = (i: number, match: (g: G) => boolean, kind: (g: G) => SpellSetPairKind): void => {
    if (mate[i] !== -1) return
    const j = suggested.findIndex((g, k) => !taken.has(k) && match(g))
    if (j === -1) return
    mate[i] = j
    kindOf[i] = kind(suggested[j])
    taken.add(j)
  }
  saved.forEach((name, i) => claim(i, (g) => sameKey(g.name) === sameKey(name), () => 'same'))
  saved.forEach((name, i) => {
    const o = olderOf.get(fold(name))
    if (o !== undefined) claim(i, (g) => sameKey(g.name) === sameKey(o.newest), () => 'older')
  })
  saved.forEach((name, i) =>
    claim(
      i,
      (g) => spellLineKey(g.name) === spellLineKey(name),
      (g) => (parseSpellRank(name).rank < parseSpellRank(g.name).rank ? 'older' : 'same')
    )
  )
  const rowOf = (i: number): SpellSetPair<G> => {
    const j = mate[i]
    const o = olderOf.get(fold(saved[i]))
    if (j === -1) return { kind: 'yours', saved: saved[i], ...(o === undefined ? {} : { older: o }) }
    const g = suggested[j]
    if (kindOf[i] === 'same') return { kind: 'same', saved: saved[i], suggested: g }
    const older = o !== undefined && sameKey(o.newest) === sameKey(g.name) ? o : { have: saved[i], newest: g.name, newestLevel: g.level }
    return { kind: 'older', saved: saved[i], suggested: g, older }
  }
  const bySuggestion = (kind: SpellSetPairKind): SpellSetPair<G>[] =>
    saved
      .map((_, i) => i)
      .filter((i) => mate[i] !== -1 && kindOf[i] === kind)
      .sort((a, b) => mate[a] - mate[b])
      .map(rowOf)
  const same = bySuggestion('same')
  const older = bySuggestion('older')
  const yours = saved.map((_, i) => i).filter((i) => mate[i] === -1).map(rowOf)
  const theirs = suggested.flatMap((g, j): SpellSetPair<G>[] => (taken.has(j) ? [] : [{ kind: 'suggested', suggested: g }]))
  return {
    pairs: [...same, ...older, ...yours, ...theirs],
    matched: same.length + older.length,
    older: older.length,
    yours: yours.length,
    suggested: theirs.length,
    total: suggested.length
  }
}

/**
 * "7 of 14 the same; 2 older rungs of a suggested spell; 3 only in yours; 5 only in the suggestion".
 * An older rung is matched across but not counted as the same: it wants the upgrade.
 */
export function pairingSummary(p: Pick<SpellSetPairing<unknown>, 'matched' | 'older' | 'yours' | 'suggested' | 'total'>): string {
  const olderPart = p.older > 0 ? `; ${String(p.older)} ${p.older === 1 ? 'older rung' : 'older rungs'} of a suggested spell` : ''
  return `${String(p.matched - p.older)} of ${String(p.total)} the same${olderPart}; ${String(p.yours)} only in yours; ${String(p.suggested)} only in the suggestion`
}

/** One saved set to pick for the compare: its label and its spells by name. */
export interface SavedSetChoice {
  key: string
  label: string
  /** The set's own name, without the character. */
  name: string
  spells: string[]
}

/**
 * Every saved set across the character files, the player's own character's first, for the
 * compare picker. Labels carry the character when more than one file has sets.
 */
export function savedSetChoices(reply: SpellSetFiles | null, me?: string): SavedSetChoice[] {
  if (reply === null) return []
  const mine = (c: string): number => (c.toLowerCase() === me?.toLowerCase() ? 0 : 1)
  const files = [...reply.files].sort((a, b) => mine(a.character) - mine(b.character))
  const many = files.length > 1
  return files.flatMap((f) =>
    spellSetRows(f, reply.names).map((r) => ({
      key: `${f.file}|${String(r.slot)}`,
      label: many ? `${f.character} (loadout ${String(f.loadout)}): ${r.name}` : r.name,
      name: r.name,
      spells: r.spells
    }))
  )
}

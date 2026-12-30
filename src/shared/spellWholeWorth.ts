// spellWholeWorth.ts - WHAT A BUFF OR A DEBUFF IS WORTH AS A WHOLE, TO SAY WHETHER A NEWER SPELL REALLY REPLACES IT.
//
// The owner (2026-12-27), on a Monk / Shaman / Warrior at 55 whose set took Spirit of Scale: "why isn't spirit of
// bih'li recommended since it has offence", and on a swap offered to him: "malosi is suggesting to be replaced
// (apparently with malo) which has no benefit that i can see really". Both came from one rule, "the newest spell of a
// line you can cast replaces the older ones", read off the spell lines alone. A line's next spell is not always more of
// the same:
//
//   Spirit of Bih`Li   run speed 55% and Attack 15      Spirit of Scale   run speed 70%, no Attack
//   Malosini           four resists down by 60          Malo              the same four down by 45
//   Riotous Health     STA 50, one target               Talisman of the Brute   STA 40, the group
//
// THE RULE (`spellRungs.supersededKeys` applies it): a newer spell replaces an older one of its line only when it is
// worth at least as much AS A WHOLE, both read at base rank at the level asked. An older one that is worth more stays
// beside it, and the set solvers choose between them as between any two spells. Read at base rank, so the owner's
// rule of 2026-11-30 stands: a newer spell that only loses to an older one's higher rank still takes the gem, with the
// hint to upgrade it (spellSetRankHints.ts).
//
// WORTH: a buff's is the buff solver's own score under the classes' weights (`buffWeights`, spellLoadout.ts), every
// effect counted. One that the first attack or cast ends (`UnlockSpell.fragile`) is worth nothing, because it cannot be
// kept up: Scale of Wolf (70%) does not replace Spirit of Wolf (55%) (fork #64). A debuff's is every point it takes off
// the enemy. Any other kind, and a spell whose page states no
// effect this can read, has none: then the line's own order decides, as before.
//
// Pure. Tests: tests/spellWholeWorth.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { buffWeights, grantsOf, scoreGrants } from './spellLoadout'
import { rampAt } from './spellStats'

/** A spell's worth as a whole at base rank, cast at `level` for these classes; undefined when it cannot be read. */
export function wholeWorth(s: UnlockSpell, classes: readonly ClassAbbr[], level: number): number | undefined {
  if (s.upgradeCategory === 'buff') {
    if (s.fragile === true) return 0
    const grants = grantsOf(s, level, 0)
    return grants.length === 0 ? undefined : scoreGrants(grants, buffWeights(classes))
  }
  if (s.upgradeCategory !== 'debuff') return undefined
  const taken = (s.grants ?? []).map((g) => (g.ramp === undefined ? g.amount : rampAt(g.ramp, level))).filter((n) => n < 0)
  return taken.length === 0 ? undefined : taken.reduce((sum, n) => sum - n, 0)
}

/** `wholeWorth` for one question, each spell read once. */
export type WorthOf = (s: UnlockSpell) => number | undefined

export function worthReader(classes: readonly ClassAbbr[], level: number): WorthOf {
  const read = new Map<string, number | undefined>()
  return (s) => {
    if (!read.has(s.name)) read.set(s.name, wholeWorth(s, classes, level))
    return read.get(s.name)
  }
}

/**
 * Whether an older spell stands beside the newer ones of its line: it has a worth, and each of them has a smaller one.
 * A newer spell with no readable worth replaces it, as the line says.
 */
export function standsBeside(older: UnlockSpell, newer: readonly UnlockSpell[], worth: WorthOf): boolean {
  const mine = worth(older)
  if (mine === undefined || mine <= 0 || newer.length === 0) return false
  return newer.every((n) => {
    const theirs = worth(n)
    return theirs !== undefined && theirs < mine
  })
}

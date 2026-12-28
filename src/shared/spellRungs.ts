// spellRungs.ts — THE NEWEST RUNG OF A LINE, AND THE LADDER READ FORWARD. The app's one rule for both.
//
// Every surface that asks "is this the newest spell of its line I can cast" asks it here: the
// Spells > Spell sets Lines list and its suggested set (`spellLineRef.ts`, and through it
// `spellSetSuggest.ts`), and the Spellbook's "Newest only" chip (`spellbook.ts`). Until 2026-11-30
// there were four readings and they disagreed (the Spellbook's ignored whether YOUR class can cast
// the successor yet and hid Endure Cold from a level-30 cleric behind Resist Cold, which a cleric
// gets at 38; the combat set's knew `replaces` only). The one kept is the most exact:
//
//   CASTABLE  - a class asked about gains the successor at or under the level asked. A successor you
//               cannot cast yet supersedes nothing: Tashania at 41 leaves Tashani the top rung of a
//               level-24 enchanter.
//   PER CLASS - judged per class, because the same name sits at a different rung for different
//               classes: a row behind its enchanter successor may still be a shaman's best. The
//               answer is `name|cls` keys; a caller decides how classes merge.
//   SAME LINE - a higher castable rung of the same shipped line supersedes too (see `supersededKeys`).
//   WORTH IT  - a newer buff or debuff replaces an older one only when it is worth at least as much as a whole
//               (owner, 2026-12-27; `spellWholeWorth.ts`): Spirit of Scale drops Spirit of Bih`Li's Attack, and Malo
//               takes less off than Malosini, so the older one stays beside it for whoever it is worth more to.
//
// The ladder is `UnlockSpell.replaces` (from `spellLines.json`), stated on the LATER rung. The
// forward reading (name -> the rungs that replace it) is built once per catalog (`forwardLadder`).
//
// TWO LEVELS SINCE RULERS OF KUNARK (`spellRankLevel.ts`): a pair's `level` is the level the player
// needs (lowered by an upgraded rank), its `baseLevel` the level the catalog states. Castable reads
// `level`; which rung is HIGHER reads the stated level (`baseLevelOf`), so a +10 rung that came five
// levels early never ranks above the rung that really replaces it.
//
// Pure and node-tested (tests/spellRungs.test.mts).

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { baseLevelOf } from './spellRankLevel'
import { standsBeside, worthReader } from './spellWholeWorth'

export function castableVia(s: UnlockSpell, cls: ClassAbbr, level: number): boolean {
  return s.at.some((p) => p.cls === cls && p.level <= level)
}

/**
 * `name|cls` for every row a CASTABLE row of that class replaces. A successor you cannot cast yet
 * supersedes nothing: Tashania at 41 leaves Tashani the top rung of a level-24 enchanter.
 *
 * AND A HIGHER CASTABLE RUNG OF THE SAME LINE SUPERSEDES TOO. `replaces` walks to the nearest
 * STRICTLY lower member (`spellLineLookup.ts` says why: Heroism and Heroic Bond at 52 do not replace
 * each other), so a same-level pair leaves one of the two replaced by nobody - Enchant Clay and
 * Enchant Silver both at 7, Illusion: Erudite and Halfling both at 12 - and the probe drew Enchant
 * Clay beside Enchant Gold. The line's own name settles it: a row is not its line's top rung while
 * the same class casts a higher rung of that line.
 *
 * ONLY ON A LADDER. A line the shipped file marks a SET (`UnlockSpell.lineSet`: travel destinations,
 * the Enchant metals, summoned stones and food, the rogue poisons) holds different spells, not
 * versions: Ring of Ro does not replace Ring of Toxxulia, and Enchant Gold does not make Enchanted
 * Clay. Until 2026-11-30 the rule read every line and the Lines list kept only a druid's newest Ring.
 *
 * Out-of-era rows are the caller's to drop first: an out-of-era successor supersedes nothing.
 */
export function supersededKeys(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number
): Set<string> {
  const out = new Set<string>()
  for (const s of spells) {
    for (const r of s.replaces ?? []) {
      if (classes.includes(r.cls) && castableVia(s, r.cls, level)) out.add(`${r.name}|${r.cls}`)
    }
  }
  const top = topRungOfLine(spells, classes, level)
  for (const s of spells) {
    if (!onLadder(s)) continue
    for (const p of s.at) {
      if (baseLevelOf(p) < (top.get(`${s.line}|${p.cls}`) ?? 0)) out.add(`${s.name}|${p.cls}`)
    }
  }
  return lessStanding(out, spells, classes, level)
}

/** What `rungsAfter` reads: each ladder's spells by line, and each `name|cls` with the spells that replace it. */
interface After {
  ladders: ReadonlyMap<string, UnlockSpell[]>
  edges: ReadonlyMap<string, UnlockSpell[]>
}

/** The castable spells up `name`'s `replaces` edges for one class, the ones in `found` left out. */
function replacers(name: string, cls: ClassAbbr, level: number, at: { edges: After['edges']; found: ReadonlyMap<string, UnlockSpell> }): UnlockSpell[] {
  return (at.edges.get(`${name}|${cls}`) ?? []).filter((up) => !at.found.has(up.name) && castableVia(up, cls, level))
}

/** The castable higher rungs of `s`'s own ladder for one class; none for a spell on no ladder. */
function higherRungs(s: UnlockSpell, cls: ClassAbbr, level: number, ladders: After['ladders']): UnlockSpell[] {
  const own = s.at.find((p) => p.cls === cls)
  if (own === undefined || !onLadder(s)) return []
  const higher = (o: UnlockSpell): boolean => o.at.some((p) => p.cls === cls && p.level <= level && baseLevelOf(p) > baseLevelOf(own))
  return (ladders.get(s.line) ?? []).filter((o) => o.name !== s.name && higher(o))
}

/** The castable spells that come after `s` for one class: up its `replaces` edges, and the higher rungs of its ladder. */
function rungsAfter(s: UnlockSpell, cls: ClassAbbr, level: number, at: After): UnlockSpell[] {
  const found = new Map<string, UnlockSpell>()
  let wave = [s.name]
  while (wave.length > 0) {
    const next = wave.flatMap((name) => replacers(name, cls, level, { edges: at.edges, found }))
    for (const up of next) found.set(up.name, up)
    wave = next.map((up) => up.name)
  }
  for (const o of higherRungs(s, cls, level, at.ladders)) found.set(o.name, o)
  return [...found.values()]
}

/**
 * The superseded keys less the older buffs and debuffs that are worth more as a whole than every castable spell after
 * them (`spellWholeWorth.ts`): those are not replaced, and stay listed beside the newer one.
 */
function lessStanding(out: Set<string>, spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): Set<string> {
  if (out.size === 0) return out
  const edges = new Map<string, UnlockSpell[]>()
  const ladders = new Map<string, UnlockSpell[]>()
  const file = (into: Map<string, UnlockSpell[]>, key: string, s: UnlockSpell): void => {
    const list = into.get(key)
    if (list === undefined) into.set(key, [s])
    else list.push(s)
  }
  for (const s of spells) {
    for (const r of s.replaces ?? []) file(edges, `${r.name}|${r.cls}`, s)
    if (onLadder(s)) file(ladders, s.line, s)
  }
  const worth = worthReader(classes, level)
  for (const s of spells) {
    if (s.upgradeCategory !== 'buff' && s.upgradeCategory !== 'debuff') continue
    for (const cls of classes) {
      const key = `${s.name}|${cls}`
      if (out.has(key) && standsBeside(s, rungsAfter(s, cls, level, { ladders, edges }), worth)) out.delete(key)
    }
  }
  return out
}

/** On a shipped LADDER: a set's members (Ring of Ro, Ring of Toxxulia) are different spells. */
function onLadder(s: UnlockSpell): s is UnlockSpell & { line: string } {
  return s.line !== undefined && s.lineSet !== true
}

/** `line|cls` -> the highest STATED level of a rung of that line the class can cast at this level. */
function topRungOfLine(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number
): Map<string, number> {
  const top = new Map<string, number>()
  for (const s of spells) {
    if (!onLadder(s)) continue
    for (const p of s.at) {
      if (!classes.includes(p.cls) || p.level > level) continue
      const key = `${s.line}|${p.cls}`
      top.set(key, Math.max(top.get(key) ?? 0, baseLevelOf(p)))
    }
  }
  return top
}

/** One forward edge: `spell` replaces the rung it is filed under, for `cls`. */
export interface ForwardRung {
  spell: UnlockSpell
  cls: ClassAbbr
}

/** Names are matched case folded: the game's spell file and the wiki do not always agree on case. */
const fold = (name: string): string => name.toLowerCase()

const ladders = new WeakMap<readonly UnlockSpell[], ReadonlyMap<string, readonly ForwardRung[]>>()

/**
 * Case-folded name -> the in-era rungs that replace it, per class: the ladder read forward.
 *
 * BUILT ONCE PER CATALOG and kept beside it (by the array's identity), so the Lines list, the rank
 * hints and every Compare of a saved set read one ladder instead of each building its own. An
 * out-of-era rung replaces nothing (the era rule `supersededKeys` states).
 */
export function forwardLadder(spells: readonly UnlockSpell[]): ReadonlyMap<string, readonly ForwardRung[]> {
  const held = ladders.get(spells)
  if (held !== undefined) return held
  const out = new Map<string, ForwardRung[]>()
  for (const s of spells) {
    if (s.outOfEra === true) continue
    for (const r of s.replaces ?? []) {
      const key = fold(r.name)
      const list = out.get(key) ?? []
      list.push({ spell: s, cls: r.cls })
      out.set(key, list)
    }
  }
  ladders.set(spells, out)
  return out
}

/** The rungs that replace `name` (any class), or none. */
export function rungsAbove(ladder: ReadonlyMap<string, readonly ForwardRung[]>, name: string): readonly ForwardRung[] {
  return ladder.get(fold(name)) ?? []
}

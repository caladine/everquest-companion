// spellCombatProc.ts - A GEM FOR A SHORT WEAPON PROC BUFF IN THE SUGGESTED COMBAT SET (fork #64).
//
// LeBigNasty, on a shaman's set: "it wasn't recommending spirit of the puma for combat". Spirit of the Puma lasts a
// minute, so the Buffs set refuses it, and no Combat role took it. Every such buff was in neither set and named nowhere.
//
// WHERE ITS GEM COMES FROM. The Combat order (spellCombatRoles.ts) is settled first and nothing in it moves:
//
//   * a gem is free: the buff takes it.
//   * the set is full: it takes the gem of the lowest ranked AREA damage spell in the set. Never a DoT's (owner,
//     2026-11-30: "for DOT's you want to put all the highest ones you have from different lines") and never a role's.
//   * no area spell to take: the set stays as it is.
//
// Whatever ends without a gem is named under "left out" with why. One gem at most, for the newest of the lines.
//
// THE PLAYER'S CHOICES WIN. An area spell's gem the player put their own spell in is not taken, a proc buff they
// placed themselves is not placed again, and an excluded one was never a candidate (spellSetOverrides.ts).
//
// SOMEBODY MUST SWING A WEAPON. The buff does nothing for a character who only casts. The classes are taken to melee
// when one of them has disciplines (`CLASS_FACTS` endurance: the melee and hybrids), or when none is a pure caster
// (`isPureCaster`): a shaman or a cleric alone may fight, a Wizard / Necromancer / Shaman does not. A group-mate who
// melees counts when the spell can be cast on others.
//
// Pure. Tests: tests/spellCombatProc.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { CLASS_FACTS, isPureCaster } from './planner/roleWeights'
import { landsOnOthers, type PartyMember } from './spellParty'
import type { SuggestedLeftOut } from './spellSetBuffSide'
import type { SuggestedGem } from './spellSetSuggest'

/** What Combat's ranking hands over: the short weapon proc buffs, newest first, and its area damage picks by name. */
export interface ProcPool {
  procs: SuggestedGem[]
  area: ReadonlySet<string>
}

/** Every other kind of set. */
export const NO_PROCS: ProcPool = { procs: [], area: new Set() }

/** Combat only: a weapon proc buff that got no gem, and the area spell that gave way to one, each with why. */
export interface CombatLeftOut {
  left?: SuggestedLeftOut[]
}

export interface ProcAt extends ProcPool {
  classes: readonly ClassAbbr[]
  spells: readonly UnlockSpell[]
  gemCount: number
  party?: readonly PartyMember[]
  /** The gems with the player's own picks laid over them. */
  picked: (gems: SuggestedGem[]) => SuggestedGem[]
}

/** Whether a character of these classes is taken to fight with a weapon (see the header). */
export function fightsInMelee(classes: readonly ClassAbbr[]): boolean {
  return classes.some((c) => CLASS_FACTS[c].endurance) || (classes.length > 0 && !classes.some(isPureCaster))
}

const leftOut = (name: string, reason: string): SuggestedLeftOut => ({ name, score: 0, beatenBy: '', loses: [], certainty: 'exact', reason })

/** Whether anyone this buff can be cast on swings a weapon. */
function hasFighter(name: string, at: ProcAt): boolean {
  if (fightsInMelee(at.classes)) return true
  const spell = at.spells.find((s) => s.name === name)
  return spell !== undefined && landsOnOthers(spell) && at.party?.some((m) => fightsInMelee(m.classes)) === true
}

/** The ranked gems with the newest useful proc buff in one of them, and what has no gem, each with why. */
export function placeProc(ranked: SuggestedGem[], at: ProcAt): { all: SuggestedGem[]; left: SuggestedLeftOut[] } {
  const { procs } = at
  if (procs.length === 0) return { all: ranked, left: [] }
  // The set as the player's picks leave it: what they placed themselves, and the gems they changed.
  const theirs = at.picked(ranked.slice(0, at.gemCount))
  const held = new Set(theirs.map((g) => g.name))
  const open = procs.filter((g) => !held.has(g.name))
  const useful = open.filter((g) => hasFighter(g.name, at))
  const left = open.filter((g) => !useful.includes(g)).map((g) => leftOut(g.name, 'a weapon proc, and nobody here fights in melee'))
  if (useful.length === 0) return { all: ranked, left }
  const placedByHand = procs.find((g) => held.has(g.name))
  if (placedByHand !== undefined) return { all: ranked, left: [...left, ...useful.map((g) => leftOut(g.name, `${placedByHand.name} is the weapon proc here`))] }
  const [proc, ...others] = useful
  const rest = [...others.map((g) => leftOut(g.name, `${proc.name} is the weapon proc here`)), ...left]
  if (ranked.length < at.gemCount) return { all: [...ranked, proc], left: rest }
  const gives = theirs.reduce((last, g, i) => (g.pickedOver === undefined && at.area.has(g.name) ? i : last), -1)
  if (gives === -1) return { all: ranked, left: [leftOut(proc.name, 'no free gem, and no area damage spell to take one from'), ...rest] }
  return { all: ranked.map((g, i) => (i === gives ? proc : g)), left: [leftOut(ranked[gives].name, `gave its gem to ${proc.name}`), ...rest] }
}

/** The left-out list less what the finished set holds, the player's own picks laid over it; absent when empty. */
export function stillLeft(left: readonly SuggestedLeftOut[], names: readonly string[]): CombatLeftOut {
  const now = left.filter((r) => !names.includes(r.name))
  return now.length === 0 ? {} : { left: now }
}

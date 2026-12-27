// spellMotes.ts - A SPELL'S UPGRADE COST SAID IN MOTES, NOT IN POINTS (owner, 2026-12-27, on Spells > Spell sets).
//
// "sort of useless to list how many points i need to level a spell, i need to know how many of what i have i need to
// dump in, or, if I don't have enough, give me the optimal. for instance, the highest guaranteed drop is fragment or
// mote of major potential. greater and others CAN drop from mobs but they are rare chance."
//
// NOTHING IS SUMMED HERE. The Mote calculator's own plan is asked (`mixPlan`, moteMix.ts: motes and fragments together,
// what the player holds spent with the fewest points left over, a spell planned as Minimum), with the calculator's own
// table of what each grade gives a spell (`MoteTable`, read off the item data) and its own counts (the Currencies
// window's, typed ones over them: `bothHeld`). A spell takes the same ten grades as an item, at its own points (a Major
// mote gives an item 5 and a spell 16), and any grade at any rank.
//
// WHAT TO GET, when the player's own do not cover it: the calculator's grade for the points still missing
// (`bestGrade`), held to Major and below (`SURE_DROP_TOP_TIER`, moteDropTiers.ts). Each of those grades has its own
// difficulty where it drops for sure; Greater and up are a rare drop, so they are never what the app sends a player for.
//
// Pure. Tests: tests/spellMotes.test.mts.

import { bestGrade, MOTE_GRADES, pointsOf, type MoteFamily, type MoteTable } from './moteCalc'
import { gradeCount } from './moteCalcText'
import { SURE_DROP_TOP_TIER } from './moteDropTiers'
import { mixPlan, type MixHeld, type MixUse } from './moteMix'
import { SPELL_MOTE_MAX_RANK } from './spellUpgrade'

/** The highest grade the app tells a player to go and get: Major's place among the grades. */
export const SURE_TOP_GRADE = MOTE_GRADES.indexOf(SURE_DROP_TOP_TIER)

/** What the calculator knows: each grade's points, and the player's own counts (null when none is read or typed). */
export interface SpellMoteInputs {
  table: MoteTable
  held: MixHeld | null
}

/** One upgrade in motes: what of the player's goes in, and what to get for the rest. */
export interface SpellMotePlan {
  /** the points the ranks take */
  points: number
  /** the player's own to spend, small grades first; empty when none is known or none helps */
  spent: MixUse[]
  /** the points their own leave missing (all of them when no count is known) */
  short: number
  /** what covers `short` in one family alone, in a grade that drops for sure; null when nothing is missing */
  get: Record<MoteFamily, { grade: number; n: number }> | null
}

/** The motes a spell takes from rank `from` to rank `to` (motes stop at X). */
export function spellMotePlan({ table, held }: SpellMoteInputs, from: number, to: number): SpellMotePlan {
  const cur = Math.max(0, Math.min(SPELL_MOTE_MAX_RANK, Math.trunc(from)))
  const want = Math.max(cur, Math.min(SPELL_MOTE_MAX_RANK, Math.trunc(to)))
  const none: MixHeld = { m: [], f: [] }
  const plan = mixPlan(table, { item: false, cur, x: 0, want, fam: 'm' }, held ?? none)
  const buy = (fam: MoteFamily): { grade: number; n: number } => {
    const grade = bestGrade(table, { item: false, fam, top: SURE_TOP_GRADE }, cur, plan.short)
    return { grade, n: Math.ceil(plan.short / pointsOf(table, { item: false, fam }, grade)) }
  }
  return { points: plan.points, spent: plan.spent, short: plan.short, get: plan.short > 0 ? { m: buy('m'), f: buy('f') } : null }
}

/** "3 Major motes and 1 Plain mote". */
function listed(parts: readonly string[]): string {
  return parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`
}

/** "2 Major motes or 1 Major fragment": either family alone covers it. */
function getWords(get: NonNullable<SpellMotePlan['get']>): string {
  return `${gradeCount(get.m.n, 'm', get.m.grade)} or ${gradeCount(get.f.n, 'f', get.f.grade)}`
}

/**
 * The plan in a few words: "use 3 Major motes and 1 Plain mote you hold", "use 2 Major motes you hold, then get 1 Major
 * mote or 1 Major fragment", or "get 2 Major motes or 1 Major fragment". Empty when the ranks take no motes.
 */
export function spellMotesText(p: SpellMotePlan): string {
  if (p.points <= 0) return ''
  const own = p.spent.length === 0 ? '' : `use ${listed(p.spent.map((u) => gradeCount(u.n, u.fam, u.grade)))} you hold`
  if (p.get === null) return own
  return own === '' ? `get ${getWords(p.get)}` : `${own}, then get ${getWords(p.get)}`
}

/** The words for the ranks `from` to `to`; with no table known (the item data did not answer), the points. */
export function spellMotesWords(inputs: SpellMoteInputs | null, from: number, to: number, points: number): string {
  if (inputs === null) return `${String(Math.round(points))} mote ${Math.round(points) === 1 ? 'point' : 'points'}`
  return spellMotesText(spellMotePlan(inputs, from, to))
}

/** One rank alone, as what to get for it: "1 Major mote or 1 Plain fragment". Their own are not counted: an earlier rank spends them. */
export function rankMotesWords(inputs: SpellMoteInputs | null, rank: number, points: number): string {
  return spellMotesWords(inputs === null ? null : { table: inputs.table, held: null }, rank - 1, rank, points).replace(/^get /, '')
}

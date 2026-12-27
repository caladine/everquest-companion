// spellSetAdvice.ts - WHAT TO DO ABOUT A SUGGESTED SET: SCRIBE, UPGRADE, SPEND MOTES (fork #57).
//
// SatoriGaming's ask: "know which spells would benefit most from being upgraded with Motes", "show which
// ones I still need to scribe", and for a spell above the level "note that it needs to be moted down before
// I can use it, and to what level". So for the gems of the set on screen, the player's own picks included:
//
//   unseen  the ones nothing shows the player has. Only an exported spellbook proves a spell is missing
//           (spellbookOwnership.ts), so without one the words are "not seen", never "you do not have".
//   needs   the ones that must be upgraded first, to what rank (`moteDownText`; spellMoteDown.ts).
//   next    what the next rank adds and costs, best gain per mote point first: the Spell upgrades tab's
//           own rule (`buildUpgradePlan`), asked of this set at its level. A buff or debuff is read on its biggest
//           point stat, at the measured 3% a rank (`statAtRank`), which that tab does not rank yet.
//   flat    the ones whose numbers no rank is measured to move (a pet, a cure, a haste), said as that.
//
// MOTES GO TO SPELLS THE PLAYER HAS (coordinator review, 2026-12-27: "Next motes: Ice Strike" over a row that
// calls Ice Strike missing). With an exported spellbook the summary and the ranking hold the spells in it, and
// the missing ones follow apart (`motesSplit`). Without one, ownership is unknown: the ranking keeps every
// spell, the summary takes the best one seen, and an unseen one is marked.
//
// NO STOPPING RANK. "What level to take them to before hitting diminishing returns" is asked for too, and there is no measured
// one: each rank adds about the same and costs twice the last. So every rank left is listed with its
// gain and its cost (`rungs`) and the player judges.
//
// Pure: no React, no Electron. Tests: tests/spellSetAdvice.test.mts.

import type { UnlockSpell } from './levelUnlocks'
import { spellMetricsForLevel } from './bestSpells'
import { spellMaxRankNow } from './eraScope'
import { rampAt, spellStatLabel, type SpellStatGrant } from './spellStats'
import { statAtRank } from './spellScale'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { observedRankRow } from './spellRanks'
import { spellbookLadder, spellbookRow } from './spellbook'
import { DEFAULT_STAT_WEIGHTS } from './spellLoadout'
import { heldRank, tierGainWords, tierValue } from './spellUpgradePlan'
import type { MoteDownNeed } from './spellMoteDown'
import type { SuggestedGem } from './spellSetSuggest'
import { motesToReach, rankNeedsRaidIngredient } from './spellUpgrade'
import { romanRank } from './spellLines'

/** One rank the player could buy next: what it costs, what the spell then does, what the rank added. */
export interface AdviceRung {
  rank: number
  /** mote points for this rank alone; 0 for the one the Kunark raid ingredient buys (`raid`) */
  motes: number
  raid?: true
  value: number
  /** what this rank adds over the one before it, as a fraction */
  gain: number
}

/** A spell of the set whose numbers ranks move. */
export interface AdviceGain {
  name: string
  /** nothing shows the player has it; whether that proves it missing is the export's to say */
  unseen?: true
  /** the rank the log saw; 0 at base or not seen */
  rank: number
  /** the log saw this spell cast or upgraded, so `rank` is its rank and not a guess */
  rankSeen: boolean
  /** what the figures are, in the gem rows' words: "dmg", "heal", or the stat ("STR") */
  measure: string
  from: number
  /** the next rank; `rungs` holds it and every later one */
  next: AdviceRung
  /** `next.gain` per mote point: the ranking */
  perMote: number
  rungs: AdviceRung[]
}

/** A spell of the set motes do not improve in numbers, or that motes cannot take further. */
export interface AdviceFlat {
  name: string
  unseen?: true
  words: string
}

export interface SetAdvice {
  /** nothing shows the player has these; empty too when the app knows none of their spells (`blind`) */
  unseen: string[]
  /** the app has seen none of the player's spells, so it cannot say which are missing */
  blind: boolean
  needs: { name: string; unseen?: true; need: MoteDownNeed }[]
  /** best gain per mote point first */
  next: AdviceGain[]
  flat: AdviceFlat[]
}

interface Ladder {
  measure: string
  /** the figure at each rank, 0 to today's top */
  values: number[]
}

/** Damage or healing at each rank, cast at `level` (the gem's own figures), where ranks are known to move it. */
function castLadder(s: UnlockSpell, level: number): Ladder | null {
  if (!spellbookRow(s, 0).payoff.magnitude) return null
  // Which of the two it is, is the Spell upgrades tab's reading; that tab reads the figure at the level a spell is
  // gained, this one at the level the set is for, as the gem's row does.
  const measure = tierValue(spellbookLadder(s)[0])?.measure
  if (measure === undefined) return null
  const values = Array.from({ length: spellMaxRankNow() + 1 }, (_, tier) => spellMetricsForLevel(s, level, { tier })?.[measure] ?? 0)
  return values[0] > 0 ? { measure: measure === 'damage' ? 'dmg' : 'heal', values } : null
}

/** A buff's or debuff's biggest point stat at each rank: a percent (haste, a slow) has no measured rate. */
function statLadder(s: UnlockSpell, level: number): Ladder | null {
  if (s.upgradeCategory !== 'buff' && s.upgradeCategory !== 'debuff') return null
  const worth = (g: SpellStatGrant): number => Math.abs((DEFAULT_STAT_WEIGHTS[g.key] ?? 0) * g.amount)
  // A stat a set is scored on: a slow's disease counters are what a cure removes, not something it gives.
  const points = (s.recourse?.grants ?? s.grants ?? []).filter((g) => !g.percent && worth(g) > 0)
  if (points.length === 0) return null
  const best = points.reduce((a, b) => (worth(b) > worth(a) ? b : a))
  const base = best.ramp === undefined ? best.amount : rampAt(best.ramp, level)
  const values = Array.from({ length: spellMaxRankNow() + 1 }, (_, rank) => Math.abs(statAtRank(base, rank)))
  return { measure: spellStatLabel(best.key), values }
}

/** Every rank past `rank`, with its cost and what it adds. */
function rungsPast(rank: number, values: readonly number[]): AdviceRung[] {
  return values.slice(rank + 1).map((value, i) => {
    const at = rank + 1 + i
    const before = values[at - 1]
    return { rank: at, motes: motesToReach(at), ...(rankNeedsRaidIngredient(at) ? { raid: true as const } : {}), value, gain: before > 0 ? (value - before) / before : 0 }
  })
}

const sentence = (words: string): string => (words === '' ? '' : ` It ${words}.`)

/** One gem's place in the advice: its next ranks, or why there is nothing to buy. */
function adviseOn(s: UnlockSpell, level: number, ranks: ObservedSpellRanksSnap | null): { gain: AdviceGain } | { flat: AdviceFlat } {
  const rank = heldRank(ranks, s.name)
  const flat = (words: string): { flat: AdviceFlat } => ({ flat: { name: s.name, words } })
  if (rank >= spellMaxRankNow()) return flat(`At rank ${romanRank(rank)}, the top.`)
  if (motesToReach(rank + 1) === 0) return flat(`At rank ${romanRank(rank)}: motes take it no further.`)
  const ladder = castLadder(s, level) ?? statLadder(s, level)
  const rungs = ladder === null ? [] : rungsPast(rank, ladder.values)
  if (ladder === null || !rungs.some((r) => r.gain > 0)) {
    return flat(`No measured gain${s.upgradeCategory === 'pet' ? ' for a pet' : ' in its numbers'}.${sentence(tierGainWords(spellbookRow(s, rank).payoff))}`)
  }
  const next = rungs[0]
  return {
    gain: {
      name: s.name,
      rank,
      rankSeen: observedRankRow(ranks, s.name) !== undefined,
      measure: ladder.measure,
      from: ladder.values[rank],
      next,
      perMote: next.gain / next.motes,
      rungs
    }
  }
}

/**
 * The advice for a set's gems. `spells` is the catalog as the player holds it and `ranks` the ranks the
 * log saw: never the "Mote up higher spells" reading, whose ranks are the ones still to buy.
 */
export function adviseSet(
  gems: readonly Pick<SuggestedGem, 'name' | 'seen' | 'needs'>[],
  at: { spells: readonly UnlockSpell[]; level: number; ranks: ObservedSpellRanksSnap | null }
): SetAdvice {
  const byName = new Map(at.spells.map((s) => [s.name, s] as const))
  const out: SetAdvice = { unseen: [], blind: gems.length > 0 && gems.every((g) => g.seen === undefined), needs: [], next: [], flat: [] }
  for (const g of gems) {
    const mark = g.seen === false ? { unseen: true as const } : {}
    if (g.seen === false) out.unseen.push(g.name)
    if (g.needs !== undefined) out.needs.push({ name: g.name, ...mark, need: g.needs })
    const s = byName.get(g.name)
    if (s === undefined) continue
    const said = adviseOn(s, at.level, at.ranks)
    if ('gain' in said) out.next.push({ ...said.gain, ...mark })
    else out.flat.push({ ...said.flat, ...mark })
  }
  out.next.sort((a, b) => b.perMote - a.perMote || a.name.localeCompare(b.name))
  return out
}

/** "+6.0%", or "none": a small number rounds to itself until a later rank. */
export function gainText(fraction: number): string {
  return fraction <= 0 ? 'none' : `+${(fraction * 100).toFixed(1)}%`
}

/**
 * What the pane calls a spell nothing shows the player has (owner, 2026-12-27: "Probably just missing if they
 * don't have the spell"): "missing" only when an exported spellbook proves it, else "not seen".
 */
export function unseenTag(exported: boolean): string {
  return exported ? 'missing' : 'not seen'
}

/** The heading over those spells, with what the word rests on. */
export function unseenWords(exported: boolean): string {
  return exported ? 'Missing from your exported spellbook' : 'Not seen in your spellbook'
}

/** The fold of those spells: "2 missing", "5 not seen"; null when there is nothing to say. */
export function missingLabel(a: Pick<SetAdvice, 'unseen' | 'blind'>, exported: boolean): string | null {
  if (a.blind) return 'Missing: not known yet'
  if (a.unseen.length === 0) return null
  return `${String(a.unseen.length)} ${unseenTag(exported)}`
}

/** What motes can go to now, and what waits until the player has the spell. */
export interface MotesSplit {
  now: Pick<SetAdvice, 'next' | 'flat'>
  /** the spells an exported spellbook proves missing; empty without one */
  later: Pick<SetAdvice, 'next' | 'flat'>
}

export function motesSplit(a: Pick<SetAdvice, 'next' | 'flat'>, exported: boolean): MotesSplit {
  const waits = (x: { unseen?: true }): boolean => exported && x.unseen === true
  return {
    now: { next: a.next.filter((g) => !waits(g)), flat: a.flat.filter((f) => !waits(f)) },
    later: { next: a.next.filter(waits), flat: a.flat.filter(waits) }
  }
}

/** The fold of what motes buy: "Next motes: Torrent of Poison +5.9%", a spell the player has when that is known. */
export function nextMotesLabel(a: Pick<SetAdvice, 'next' | 'flat'>, exported: boolean): string {
  const { now, later } = motesSplit(a, exported)
  const gains = now.next.filter((g) => g.next.gain > 0)
  const best = gains.find((g) => g.unseen !== true) ?? gains.at(0)
  if (best !== undefined) return `Next motes: ${best.name} ${gainText(best.next.gain)}${best.unseen === true ? ` (${unseenTag(exported)})` : ''}`
  return `Next motes: no measured gain${later.next.length > 0 ? ' on the spells you have' : ''}`
}

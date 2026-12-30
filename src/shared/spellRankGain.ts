// spellRankGain.ts - WHAT ONE MORE RANK OF A SPELL REALLY GIVES, AND HOW MUCH THAT IS WORTH.
//
// The owner (2026-12-30), on "Next motes: Inner Fire +5.0%" over a level 55 Buffs set: "Inner fire adds so
// little, why is it recommended for upgrade first?" The advice ranked each spell by the share its biggest stat
// gained. Inner Fire's 20 HP and 3% round up to 21, which reads +5.0%; Talisman of Kragg's 365 to 376 HP reads
// +3.0%. So 1 HP came before 11 HP at the same cost, and the rounding picked the order.
//
// THE RULE:
//   * FIVE KINDS THAT ARE NEVER COMPARED: damage, weapon procs, healing, buffs, debuffs. No one number makes 10 STR and 40
//     damage the same thing, so each kind has its own order.
//   * A BUFF is worth every stat it gives, by the weights the set was built with (`buffWeights`): Avatar is
//     credited with all of its stats, and Charisma counts only for the classes that use it.
//   * A DEBUFF is worth the points it takes off the enemy, as `spellWholeWorth.ts` reads one.
//   * A SHORT WEAPON PROC BUFF (Spirit of the Puma) is worth its length and its proc. The owner (2026-12-30) takes
//     Puma to XI because the proc's damage steps up and "it also increases the duration, so you're not having to
//     manage casing it every minute". A rank adds a tenth of the base length; the proc is cast at half the buff's
//     rank, so it steps at every second one. What a proc's step is worth differs by proc, so none is priced: each
//     such buff's rank counts alike and the cost sets their order. Only a buff recast in the fight (1 to 20
//     minutes, Combat's own band): for one kept up anyway, more minutes are no gain.
//   * DAMAGE and HEALING are what one cast does to one target, every tick counted.
//   * THE ORDER READS THE GAIN BEFORE ROUNDING (`perRank`): the rates are straight lines, so every rank adds the
//     same. What is SHOWN is the game's rounded figure, which some ranks do not move at all.
//
// NOT COUNTED: "HP when cast" (the same health as the buff's HP, given once), and what no rank is measured to
// move: a percent (haste, a slow), a regen, the proc of a long buff (docs/community/agent/MEASURED.md, "What a rank adds").
//
// Pure: no React, no Electron. Tests: tests/spellRankGain.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { spellMetricsForLevel } from './bestSpells'
import { spellMaxRankNow } from './eraScope'
import { buffKeepFloorMs } from './spellSetBuffSide'
import { buffWeights, DEFAULT_STAT_WEIGHTS, grantsOf, landsOnPet, type StatWeights } from './spellLoadout'
import { regenLasts } from './spellMetrics'
import { SPELL_STAT_RANK_PERCENT, statAtRank } from './spellScale'
import { spellbookLadder, spellbookRow } from './spellbook'
import { spellStatLabel, type SpellStatGrant, type SpellStatKey } from './spellStats'
import { tierValue } from './spellUpgradePlan'
import { SPELL_MOTE_MAX_RANK, type UpgradeCategory } from './spellUpgrade'

export type GainKind = 'damage' | 'proc' | 'heal' | 'buff' | 'debuff'

/** One thing a rank adds, as the game rounds it: "+11 HP", "+39 dmg", "-2 Magic resist" (off an enemy). */
export interface StatGain {
  /** "HP", "STR"; "dmg" and "heal" for a cast; "sec" and "proc rank" for a short proc buff */
  label: string
  amount: number
}

/** A spell's figures at each rank, for a spell whose figures ranks are measured to move. */
export interface RankLadder {
  kind: GainKind
  /** what `values` are, in the gem rows' words: "dmg", "heal", or the buff's weightiest stat ("HP") */
  measure: string
  /** that figure at each rank, 0 to today's top */
  values: number[]
  /** everything this rank adds over the one before it; empty when rounding hides it */
  gainsAt: (rank: number) => StatGain[]
  /** what one rank is worth before rounding, on this kind's own scale */
  perRank: number
}

const TICK_MS = 6000

/** `grantsOf` states these beside the points: a regen and a proc have no measured rate, and `HP_ON_CAST` is the buff's own HP again. */
const NOT_COUNTED: ReadonlySet<SpellStatKey> = new Set(['HP_ON_CAST', 'HP_REGEN', 'MANA_REGEN', 'MELEE_PROC'])

/** Every rank from base to today's top. */
const everyRank = <T>(read: (rank: number) => T): T[] => Array.from({ length: spellMaxRankNow() + 1 }, (_, rank) => read(rank))

/** Damage or healing at each rank, cast at `level` (the gem's own figures), where ranks are known to move it. */
function castLadder(s: UnlockSpell, level: number): RankLadder | null {
  // A regen that is kept up: its rate is in doubt (Chloroplast stays 16 a tick at VIII), so no figure is claimed.
  if (s.upgradeCategory === 'hot' && regenLasts((s.durationMs ?? 0) / TICK_MS)) return null
  if (!spellbookRow(s, 0).payoff.magnitude) return null
  // Which of the two it is, is the Spell upgrades tab's reading; that tab reads the figure at the level a spell is
  // gained, this one at the level the set is for, as the gem's row does.
  const kind = tierValue(spellbookLadder(s)[0])?.measure
  if (kind === undefined) return null
  const values = everyRank((tier) => spellMetricsForLevel(s, level, { tier })?.[kind] ?? 0)
  if (values[0] <= 0) return null
  const measure = kind === 'damage' ? 'dmg' : 'heal'
  return {
    kind,
    measure,
    values,
    gainsAt: (rank) => shownGains([{ label: measure, at: (r) => values[r] }], rank),
    // The figures are cut to whole numbers, by tick too, so the line is read over the whole ladder.
    perRank: (values[SPELL_MOTE_MAX_RANK] - values[0]) / SPELL_MOTE_MAX_RANK
  }
}

/** What each figure adds at `rank`, less those the rounding leaves where they were. */
function shownGains(figures: readonly { label: string; at: (rank: number) => number }[], rank: number): StatGain[] {
  return figures.map((f) => ({ label: f.label, amount: Math.round(f.at(rank)) - Math.round(f.at(rank - 1)) })).filter((g) => g.amount !== 0)
}

/**
 * The spell's point stats that ranks move, used by these classes or not, each stat once: five pages (Blessing of
 * Temperance: "Increase Max HP by 800", "Increase Hitpoints by 800") state the health on cast as a second HP line.
 */
function growing(s: UnlockSpell, level: number): SpellStatGrant[] {
  const points = grantsOf(s, level, 0).filter((g) => !g.percent && g.amount !== 0 && !NOT_COUNTED.has(g.key))
  return points.filter((g, i) => points.findIndex((x) => x.key === g.key) === i)
}

const STAT_KINDS: ReadonlySet<UpgradeCategory> = new Set(['buff', 'debuff', 'hot'])

const isDebuff = (s: UnlockSpell): boolean => s.upgradeCategory === 'debuff' && s.recourse === undefined

/** The weights the set builder reads this buff by: a pet's are the table as it is. */
const weightsFor = (s: UnlockSpell, classes: readonly ClassAbbr[]): StatWeights => (landsOnPet(s) ? DEFAULT_STAT_WEIGHTS : buffWeights(classes))

/** A buff's or debuff's point stats at each rank, the weightiest first. */
function statLadder(s: UnlockSpell, level: number, classes: readonly ClassAbbr[]): RankLadder | null {
  // A nuke, a DoT or a heal with no figure to read is not turned into a buff by a stat it also moves.
  if (s.recourse === undefined && !STAT_KINDS.has(s.upgradeCategory ?? 'other')) return null
  const debuff = isDebuff(s)
  const weights = weightsFor(s, classes)
  // A debuff counts each point it takes off alike; the counters a cure removes have no weight, so they never count.
  const worth = (g: SpellStatGrant): number => (debuff ? Math.abs(g.amount) : (weights[g.key] ?? 0) * g.amount)
  const points = growing(s, level).filter((g) => (weights[g.key] ?? 0) > 0 && (!debuff || g.amount < 0))
  const perRank = (points.reduce((sum, g) => sum + worth(g), 0) * SPELL_STAT_RANK_PERCENT) / 100
  if (perRank <= 0) return null
  const byWorth = [...points].sort((a, b) => worth(b) - worth(a))
  const best = byWorth[0]
  return {
    kind: debuff ? 'debuff' : 'buff',
    measure: spellStatLabel(best.key),
    values: everyRank((rank) => Math.abs(statAtRank(best.amount, rank))),
    gainsAt: (rank) => shownGains(byWorth.map((g) => ({ label: spellStatLabel(g.key), at: (r) => statAtRank(g.amount, r) })), rank),
    perRank
  }
}

/** A weapon proc buff recast in the fight: its base length and its proc's rank (see the header). */
function procLadder(s: UnlockSpell, level: number): RankLadder | null {
  const ms = s.durationMs ?? 0
  if (s.proc !== true || s.permanent === true || !(ms > 0 && regenLasts(ms / TICK_MS) && ms < buffKeepFloorMs(level))) return null
  const values = spellbookLadder(s).map((r) => ((r.durationTicks ?? 0) * TICK_MS) / 1000)
  const figures = [
    { label: 'sec', at: (rank: number) => values[rank] },
    // An odd rank's proc is not measured: the step is claimed at the even one.
    { label: 'proc rank', at: (rank: number) => Math.floor(rank / 2) }
  ]
  return { kind: 'proc', measure: 'sec', values, gainsAt: (rank) => shownGains(figures, rank), perRank: 1 }
}

/** The spell at each rank, or null when no rank is measured to give these classes more. */
export function rankLadder(s: UnlockSpell, level: number, classes: readonly ClassAbbr[]): RankLadder | null {
  // A buff is its stats, whatever else its page totals; every other kind is what it casts first.
  if (s.upgradeCategory === 'buff' || s.recourse !== undefined) return procLadder(s, level) ?? statLadder(s, level, classes)
  return castLadder(s, level) ?? statLadder(s, level, classes)
}

/** The stats that grow with rank and do nothing for these classes ("CHA"), when a spell has no others. */
export function uselessGrowth(s: UnlockSpell, level: number, classes: readonly ClassAbbr[]): string[] {
  if (s.upgradeCategory !== 'buff' || rankLadder(s, level, classes) !== null) return []
  const weights = weightsFor(s, classes)
  return [...new Set(growing(s, level).filter((g) => g.amount > 0 && weights[g.key] === 0).map((g) => spellStatLabel(g.key)))]
}

/** "+3 STR, +3 DEX", the weightiest first; past `max`, "+3 STR, +3 DEX and 2 more". '' for nothing. */
export function gainsText(gains: readonly StatGain[], max = gains.length): string {
  const words = gains.slice(0, max).map((g) => `${g.amount > 0 ? '+' : '-'}${String(Math.abs(g.amount))} ${g.label}`)
  const rest = gains.length - words.length
  return `${words.join(', ')}${rest > 0 ? ` and ${String(rest)} more` : ''}`
}

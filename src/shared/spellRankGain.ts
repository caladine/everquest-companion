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
//   * A SHORT WEAPON PROC BUFF (Spirit of the Puma) lasts longer with every rank, and its proc is cast at half the
//     buff's rank, so it is stronger at every second one. The owner (2026-12-30) takes Puma to XI for both: "you're
//     not having to manage casing it every minute". Both are said in words: no seconds, because his log has VIII at
//     about 175 s where the reported tenth a rank gives 108. No worth is put on them either, so each such buff's rank
//     counts alike and the cost sets their order. Which buffs these are is Combat's own rule (`isShortProcBuff`):
//     for a buff kept up anyway, more minutes are no gain.
//   * DAMAGE and HEALING are what one cast does to one target, every tick counted.
//   * THE ORDER READS THE GAIN BEFORE ROUNDING (`perRank`): the rates are straight lines, so every rank adds the
//     same. What is SHOWN is the game's rounded figure, which some ranks do not move at all.
//   * A SMALL GAIN COMES AFTER EVERY BIGGER ONE, however cheap (`gainTier`). By cost alone the complaint came back
//     with ranks as players hold them: a first rank costs 1 and the eighth 128, so with the big buffs at VII a +1
//     Magic resist and Inner Fire's +1 HP stood over Kragg's +11 HP. Small is 1 point in all as shown, so +1 to
//     three stats is not. A rank that shows nothing comes last.
//
// NOT COUNTED: "HP when cast" (the same health as the buff's HP, given once), and what no rank is measured to
// move: a percent (haste, a slow), a regen, the proc of a long buff (docs/community/agent/MEASURED.md, "What a rank adds").
//
// Pure: no React, no Electron. Tests: tests/spellRankGain.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { spellMetricsForLevel } from './bestSpells'
import { spellMaxRankNow } from './eraScope'
import { isShortProcBuff } from './spellCombatRoles'
import type { StackSpellView } from './spellStack'
import { buffWeights, DEFAULT_STAT_WEIGHTS, grantsOf, landsOnPet, type StatWeights } from './spellLoadout'
import { regenLasts } from './spellMetrics'
import { SPELL_STAT_RANK_PERCENT, statAtRank } from './spellScale'
import { spellbookLadder, spellbookRow } from './spellbook'
import { spellStatLabel, type SpellStatGrant, type SpellStatKey } from './spellStats'
import { tierValue } from './spellUpgradePlan'
import { SPELL_MOTE_MAX_RANK, type UpgradeCategory } from './spellUpgrade'

export type GainKind = 'damage' | 'proc' | 'heal' | 'buff' | 'debuff'

/** One thing a rank adds, as the game rounds it: "+11 HP", "+39 dmg", "-2 Magic resist" (off an enemy), "lasts longer". */
export interface StatGain {
  /** "HP", "STR"; "dmg" and "heal" for a cast; for a short proc buff the words themselves */
  label: string
  /** absent where the app claims the gain and no number for it */
  amount?: number
}

/** A spell's figures at each rank, for a spell whose figures ranks are measured to move. */
export interface RankLadder {
  kind: GainKind
  /** what `values` are, in the gem rows' words: "dmg", "heal", or the buff's weightiest stat ("HP") */
  measure: string
  /** that figure at each rank, 0 to today's top; empty where there is no number to claim */
  values: number[]
  /** everything this rank adds over the one before it; empty when rounding hides it */
  gainsAt: (rank: number) => StatGain[]
  /** what one rank is worth before rounding, on this kind's own scale */
  perRank: number
}

/** Who a spell is read for. `views` are the client's rows the set was built with, for a buff's length. */
export interface RankAt {
  level: number
  classes: readonly ClassAbbr[]
  views?: ReadonlyMap<string, StackSpellView>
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

/** A weapon proc buff recast in the fight: longer at every rank, and a stronger proc at every second (see the header). */
function procLadder(s: UnlockSpell, at: RankAt): RankLadder | null {
  if (!isShortProcBuff(s, at)) return null
  // An odd rank's proc is not measured: the step is claimed at the even one.
  const gainsAt = (rank: number): StatGain[] => [{ label: 'lasts longer' }, ...(rank % 2 === 0 ? [{ label: 'stronger proc' }] : [])]
  return { kind: 'proc', measure: '', values: [], gainsAt, perRank: 1 }
}

/** The spell at each rank, or null when no rank is measured to give these classes more. */
export function rankLadder(s: UnlockSpell, at: RankAt): RankLadder | null {
  const { level, classes } = at
  // A buff is its stats, whatever else its page totals; every other kind is what it casts first.
  if (s.upgradeCategory === 'buff' || s.recourse !== undefined) return procLadder(s, at) ?? statLadder(s, level, classes)
  return castLadder(s, level) ?? statLadder(s, level, classes)
}

/** The stats that grow with rank and do nothing for these classes ("CHA"), when a spell has no others. */
export function uselessGrowth(s: UnlockSpell, at: RankAt): string[] {
  if (s.upgradeCategory !== 'buff' || rankLadder(s, at) !== null) return []
  const weights = weightsFor(s, at.classes)
  return [...new Set(growing(s, at.level).filter((g) => g.amount > 0 && weights[g.key] === 0).map((g) => spellStatLabel(g.key)))]
}

/** The most points a small gain comes to. */
const SMALL_POINTS = 1

/** The points a rank shows in all, a growing penalty taken off a buff; one with no number is no small one. */
function shownPoints(kind: GainKind, gains: readonly StatGain[]): number {
  if (gains.some((g) => g.amount === undefined)) return Number.POSITIVE_INFINITY
  return gains.reduce((sum, g) => sum + (kind === 'debuff' ? Math.abs(g.amount ?? 0) : (g.amount ?? 0)), 0)
}

/** Where a rank stands before its cost is asked: 0 a real gain, 1 a small one, 2 one that shows nothing. */
export function gainTier(kind: GainKind, gains: readonly StatGain[]): 0 | 1 | 2 {
  if (gains.length === 0) return 2
  return shownPoints(kind, gains) > SMALL_POINTS ? 0 : 1
}

/** "+3 STR, +3 DEX", the weightiest first; past `max`, "+3 STR, +3 DEX and 2 more"; "lasts longer". '' for nothing. */
export function gainsText(gains: readonly StatGain[], max = gains.length): string {
  const words = gains.slice(0, max).map((g) => (g.amount === undefined ? g.label : `${g.amount > 0 ? '+' : '-'}${String(Math.abs(g.amount))} ${g.label}`))
  const rest = gains.length - words.length
  return `${words.join(', ')}${rest > 0 ? ` and ${String(rest)} more` : ''}`
}

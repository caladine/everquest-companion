// spellSetAdvice.ts - WHAT TO DO ABOUT A SUGGESTED SET: SCRIBE, UPGRADE, SPEND MOTES (fork #57).
//
// SatoriGaming's ask: "know which spells would benefit most from being upgraded with Motes", "show which
// ones I still need to scribe", and for a spell above the level "note that it needs to be moted down before
// I can use it, and to what level". So for the gems of the set on screen, the player's own picks included:
//
//   unseen  the ones nothing shows the player has. Only an exported spellbook proves a spell is missing
//           (spellbookOwnership.ts), so without one the words are "not seen", never "you do not have".
//   needs   the ones that must be upgraded first, to what rank (`moteDownText`; spellMoteDown.ts).
//   next    what the next rank adds and costs, best gain for its cost first. Damage, procs, healing, buffs and debuffs
//           each have an order of their own, the set's own kind first: spellRankGain.ts holds the rule, and why
//           a share of the spell's own figure is not it (owner, 2026-12-30: "Inner fire adds so little").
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
import { spellMaxRankNow } from './eraScope'
import { gainsText, gainTier, rankLadder, uselessGrowth, type GainKind, type RankAt, type RankLadder, type StatGain } from './spellRankGain'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { observedRankRow } from './spellRanks'
import { spellbookRow } from './spellbook'
import { heldRank, tierGainWords } from './spellUpgradePlan'
import type { MoteDownNeed } from './spellMoteDown'
import type { SuggestedGem, SuggestPaneKind } from './spellSetSuggest'
import { motesToReach, rankNeedsRaidIngredient } from './spellUpgrade'
import { romanRank } from './spellLines'

/** One rank the player could buy next: what it costs, what the spell then does, what the rank added. */
export interface AdviceRung {
  rank: number
  /** mote points for this rank alone; 0 for the one the Kunark raid ingredient buys (`raid`) */
  motes: number
  raid?: true
  /** the spell's main figure at this rank (`AdviceGain.measure`); absent where the gain is words */
  value?: number
  /** what this rank really adds over the one before it; empty when rounding hides it */
  gains: StatGain[]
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
  /** only spells of one kind are compared */
  kind: GainKind
  /** what `from` and `value` are, in the gem rows' words: "dmg", "heal", or the weightiest stat ("STR") */
  measure: string
  from?: number
  /** the next rank; `rungs` holds it and every later one */
  next: AdviceRung
  /** what the rank is worth before rounding, per mote point: the ranking within the kind */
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
  /** kind by kind, the set's own first; in each, best gain per mote point first, the small ones after (`gainTier`) */
  next: AdviceGain[]
  flat: AdviceFlat[]
}

const valueAt = (ladder: RankLadder, rank: number): { value?: number } => (ladder.values.length === 0 ? {} : { value: ladder.values[rank] })

/** Every rank past `rank`, with its cost and what it adds. */
function rungsPast(rank: number, ladder: RankLadder): AdviceRung[] {
  return Array.from({ length: spellMaxRankNow() - rank }, (_, i) => {
    const at = rank + 1 + i
    return { rank: at, motes: motesToReach(at), ...(rankNeedsRaidIngredient(at) ? { raid: true as const } : {}), ...valueAt(ladder, at), gains: ladder.gainsAt(at) }
  })
}

/** Who the set is for: what a buff is worth depends on the classes. */
interface AdviseAt extends RankAt {
  ranks: ObservedSpellRanksSnap | null
}

const sentence = (words: string): string => (words === '' ? '' : ` It ${words}.`)

/** Why no rank is worth motes here: nothing measured moves, or only a stat these classes do not use. */
function noGainWords(s: UnlockSpell, rank: number, at: AdviseAt): string {
  const useless = uselessGrowth(s, at)
  const why = useless.length > 0 ? `Only ${useless.join(' and ')} grows, no use to your classes.` : `No measured gain${s.upgradeCategory === 'pet' ? ' for a pet' : ' in its numbers'}.`
  return `${why}${sentence(tierGainWords(spellbookRow(s, rank).payoff))}`
}

/** One gem's place in the advice: its next ranks, or why there is nothing to buy. */
function adviseOn(s: UnlockSpell, at: AdviseAt): { gain: AdviceGain } | { flat: AdviceFlat } {
  const rank = heldRank(at.ranks, s.name)
  const flat = (words: string): { flat: AdviceFlat } => ({ flat: { name: s.name, words } })
  if (rank >= spellMaxRankNow()) return flat(`At rank ${romanRank(rank)}, the top.`)
  if (motesToReach(rank + 1) === 0) return flat(`At rank ${romanRank(rank)}: motes take it no further.`)
  const ladder = rankLadder(s, at)
  const rungs = ladder === null ? [] : rungsPast(rank, ladder)
  if (ladder === null || !rungs.some((r) => r.gains.length > 0)) return flat(noGainWords(s, rank, at))
  const next = rungs[0]
  return {
    gain: {
      name: s.name,
      rank,
      rankSeen: observedRankRow(at.ranks, s.name) !== undefined,
      kind: ladder.kind,
      measure: ladder.measure,
      ...(ladder.values.length === 0 ? {} : { from: ladder.values[rank] }),
      next,
      perMote: ladder.perRank / next.motes,
      rungs
    }
  }
}

const tierOf = (g: Pick<AdviceGain, 'kind' | 'next'>): number => gainTier(g.kind, g.next.gains)

/** The kinds in the order a set shows them: its own first. */
function kindOrder(set: SuggestPaneKind | undefined): readonly GainKind[] {
  if (set === undefined || set === 'damage') return ['damage', 'proc', 'heal', 'buff', 'debuff']
  return set === 'heal' ? ['heal', 'damage', 'proc', 'buff', 'debuff'] : ['buff', 'debuff', 'proc', 'heal', 'damage']
}

type AdviceGem = Pick<SuggestedGem, 'name' | 'seen' | 'needs' | 'contests'>

/** The gems that give nothing because one the player picked takes their place (`placePicks`), by that one's name. */
function displaced(gems: readonly AdviceGem[]): Map<string, string> {
  const by = new Map<string, string>()
  for (const g of gems) for (const c of g.contests ?? []) if (c.leftOut === true && !by.has(c.name)) by.set(c.name, g.name)
  return by
}

/**
 * The advice for a set's gems. `spells` is the catalog as the player holds it and `ranks` the ranks the
 * log saw: never the "Mote up higher spells" reading, whose ranks are the ones still to buy. `among` is the
 * whole set when `gems` is a part of it. The solver keeps only buffs that stack, so a stat is lost to another
 * gem only through a pick of the player's own.
 */
export function adviseSet(
  gems: readonly AdviceGem[],
  at: AdviseAt & { spells: readonly UnlockSpell[]; kind?: SuggestPaneKind; among?: readonly AdviceGem[] }
): SetAdvice {
  const byName = new Map(at.spells.map((s) => [s.name, s] as const))
  const lost = displaced(at.among ?? gems)
  const out: SetAdvice = { unseen: [], blind: gems.length > 0 && gems.every((g) => g.seen === undefined), needs: [], next: [], flat: [] }
  for (const g of gems) {
    const mark = g.seen === false ? { unseen: true as const } : {}
    if (g.seen === false) out.unseen.push(g.name)
    if (g.needs !== undefined) out.needs.push({ name: g.name, ...mark, need: g.needs })
    const s = byName.get(g.name)
    if (s === undefined) continue
    const winner = lost.get(g.name)
    const said = winner === undefined ? adviseOn(s, at) : { flat: { name: g.name, words: `Does not stack with ${winner}, so it adds nothing here.` } }
    if ('gain' in said) out.next.push({ ...said.gain, ...mark })
    else out.flat.push({ ...said.flat, ...mark })
  }
  const order = kindOrder(at.kind)
  out.next.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || tierOf(a) - tierOf(b) || b.perMote - a.perMote || a.name.localeCompare(b.name))
  return out
}

/** The kinds a list of gains holds, in its own order. */
export function kindsOf(next: readonly Pick<AdviceGain, 'kind'>[]): GainKind[] {
  return [...new Set(next.map((g) => g.kind))]
}

/** What the next rank shows, all its figures together: the Gain column's sort. */
export function gainSize(g: Pick<AdviceGain, 'next'>): number {
  return g.next.gains.reduce((sum, x) => sum + Math.abs(x.amount ?? 0), 0)
}

/**
 * The table's rows: each kind apart, in the order the rows come in, so no sort mixes two kinds. `cap` rows of each
 * until `all`; `short` is how many the capped table draws.
 */
export function gainsByKind<G extends Pick<AdviceGain, 'kind'>>(
  sorted: readonly G[],
  show: { kinds: readonly GainKind[]; cap: number; all: boolean }
): { groups: { kind: GainKind; rows: G[] }[]; short: number } {
  const whole = show.kinds.map((kind) => ({ kind, rows: sorted.filter((g) => g.kind === kind) }))
  return {
    groups: show.all ? whole : whole.map(({ kind, rows }) => ({ kind, rows: rows.slice(0, show.cap) })),
    short: whole.reduce((sum, k) => sum + Math.min(show.cap, k.rows.length), 0)
  }
}

/** What the next rank adds: "+11 HP", or the first rank that shows one: "no change until III". */
export function nextGainText(g: Pick<AdviceGain, 'rungs'>, max?: number): string {
  if (g.rungs[0].gains.length > 0) return gainsText(g.rungs[0].gains, max)
  const first = g.rungs.find((r) => r.gains.length > 0)
  return first === undefined ? 'no change' : `no change until ${romanRank(first.rank)}`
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

const KIND_WORD: Readonly<Record<GainKind, string>> = { damage: 'damage', proc: 'weapon procs', heal: 'healing', buff: 'buffs', debuff: 'debuffs' }

/** The most stats the fold's line names. */
const LABEL_STATS = 2

/**
 * The fold of what motes buy: "Next motes: Talisman of Kragg +11 HP", a spell the player has when that is known. A
 * set of several kinds has no one answer, so the line says which kind it answers for: "Next motes for damage: ...".
 * With nothing but small gains left it names none of them: a +1 is not presented as a good buy.
 */
export function nextMotesLabel(a: Pick<SetAdvice, 'next' | 'flat'>, exported: boolean): string {
  const { now, later } = motesSplit(a, exported)
  if (now.next.length === 0) return `Next motes: no measured gain${later.next.length > 0 ? ' on the spells you have' : ''}`
  const real = now.next.filter((g) => tierOf(g) === 0)
  const best = real.find((g) => g.unseen !== true) ?? real.at(0)
  if (best === undefined) return `Next motes: only small gains left${later.next.some((g) => tierOf(g) === 0) ? ' on the spells you have' : ''}`
  const what = kindsOf(now.next).length > 1 ? `Next motes for ${KIND_WORD[best.kind]}` : 'Next motes'
  return `${what}: ${best.name} ${nextGainText(best, LABEL_STATS)}${best.unseen === true ? ` (${unseenTag(exported)})` : ''}`
}

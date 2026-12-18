// shared/factionLogWays.ts — the player's OWN LOG as a source of ways to raise a faction (owner, 2026-12-17: "if they
// kill something that generate positive faction or 'can't get any better' we should make sure we record that as a
// source right? if missing from the wiki, the wiki gaps would already have this data, easy to pull in then no?").
// Pure; the Factions tab's Ways list, best line, race cards and Quick wins read it through useFactionBestWays.ts.
//
// THE DATA IS WIKI GAPS' OWN, never a second reading of the log: the engine pairs every kill with the faction lines
// printed just before its death line (gaps_trade.rs `killFactions`, served in the `gaps` module, the archive merged
// in by main; shared/gapFactions.ts `KillFaction`). A pair raised the faction when its stated amount is above 0, or,
// with no amount, when it is the at-max line ("Your faction standing with X could not possibly get any better.",
// MEASURED.md "Faction": EQL prints no classic "got better" line): the kill still pushes the faction up, the player
// just has no room left. The newest kill's date comes from the kills module (shared/kills.ts).
//
// A MOB THE WIKI ALREADY LISTS for the faction is not a second way: its wiki way wears the log's count (`seen`). A mob
// the wiki lists but the tab's filters set aside stays set aside with it. Every other raising mob is a way of its own
// (`logOnly`), labelled as the log's: its change is the log's amount, else "+?" (seen only at max).

import { factionSquash } from './quests/questMarks'
import { gapMobKey } from './gapMemo'
import { factionNameKey } from './outputs/factions'
import type { KillFaction } from './gapFactions'
import { byBestWay, factionWays, repeatsToMax, runLoss, type FactionWay, type WayAlso, type WayRank, type WaySeen } from './factionWays'

/** One other faction the log saw the mob's kills move. */
export interface LogSide {
  faction: string
  up: boolean
  /** the amount most lines stated; absent when only at-cap lines were seen */
  amount?: number
}

/** A mob whose kills, in the player's log, raised one faction. */
export interface LogKill {
  mob: string
  seen: WaySeen
  /** every other faction the same kills moved */
  sides: LogSide[]
}

/** Did the pair's lines raise the faction: the stated amount's sign, else the at-cap line's "better". */
export function pairRaised(p: Pick<KillFaction, 'adjust' | 'raised'>): boolean {
  return p.adjust !== undefined ? p.adjust > 0 : p.raised === true
}

const sideOf = (p: KillFaction): LogSide => ({ faction: p.faction, up: pairRaised(p), ...(p.adjust === undefined ? {} : { amount: p.adjust }) })

/**
 * Every faction's raising kills from the log, keyed by `factionSquash(faction)`: one entry per mob, its kill count,
 * zone, amount and newest kill (`lastTsOf`, by the log's mob name). Built once per served pairs list.
 */
export function logRaiseIndex(pairs: readonly KillFaction[], lastTsOf: (mob: string) => number | undefined = () => undefined): Map<string, LogKill[]> {
  const byMob = new Map<string, KillFaction[]>()
  for (const p of pairs) {
    const k = gapMobKey(p.mob)
    const list = byMob.get(k)
    if (list === undefined) byMob.set(k, [p])
    else list.push(p)
  }
  const out = new Map<string, LogKill[]>()
  for (const list of byMob.values()) {
    for (const p of list) {
      if (!pairRaised(p)) continue
      const lastTs = lastTsOf(p.mob)
      const seen: WaySeen = { kills: p.n, zone: p.zone, ...(lastTs === undefined ? {} : { lastTs }), ...(p.adjust === undefined ? {} : { amount: p.adjust }) }
      const key = factionSquash(p.faction)
      const kill: LogKill = { mob: p.mob, seen, sides: list.filter((o) => o !== p && factionSquash(o.faction) !== key).map(sideOf) }
      const kills = out.get(key)
      if (kills === undefined) out.set(key, [kill])
      else kills.push(kill)
    }
  }
  return out
}

const signed = (n: number): string => (n > 0 ? `+${String(n)}` : n < 0 ? `−${String(-n)}` : '0')

function alsoOf(s: LogSide, rank: WayRank): WayAlso {
  const words = s.amount === undefined ? (s.up ? '+?' : '−?') : signed(s.amount)
  const mute = !s.up && rank.care?.(s.faction).tone === 'mute'
  return { faction: s.faction, key: factionNameKey(s.faction), up: s.up, words, ...(mute ? { mute: true as const } : {}) }
}

/** A log-only kill as a way: the log's amount per kill (none at the cap), the repeats to max, the cared-about loss. */
export function logWay(k: LogKill, toMax: number, rank: WayRank): FactionWay {
  const per = k.seen.amount !== undefined && k.seen.amount > 0 ? k.seen.amount : undefined
  const repeats = repeatsToMax(toMax, per)
  const losses = k.sides.filter((s) => !s.up).map((s) => ({ faction: s.faction, ...(s.amount === undefined ? {} : { per: Math.abs(s.amount) }) }))
  const loss = runLoss(losses, repeats ?? 1, rank.care)
  return {
    kind: 'mob',
    name: k.mob,
    page: '',
    where: k.seen.zone,
    ...(per === undefined ? {} : { per }),
    perWords: per === undefined ? '+?' : signed(per),
    ...(repeats === undefined ? {} : { repeats }),
    also: k.sides.map((s) => alsoOf(s, rank)),
    ...(loss === undefined ? {} : { loss }),
    seen: k.seen,
    logOnly: true
  }
}

/** What the Ways list is built from: the wiki's (`factionWays`) and the log's. */
export type WaysInput = Parameters<typeof factionWays>[0] & {
  /** the faction's raising kills in the player's log (`logRaiseIndex`) */
  log?: readonly LogKill[]
  /** EVERY mob the wiki says raises the faction, before the filters, by `gapMobKey`: a log kill of one is never a way
   *  of its own (default: the kills passed in) */
  wikiMobs?: ReadonlySet<string>
  /** "No loss I care about": a log way that loses on a faction the player cares about is set aside */
  clean?: boolean
}

/** The log's raising kills no wiki page lists for the faction (before any filter). */
export function logOnlyKills(log: readonly LogKill[] | undefined, wikiMobs: ReadonlySet<string>): LogKill[] {
  return (log ?? []).filter((k) => !wikiMobs.has(gapMobKey(k.mob)))
}

/** Every way to raise the faction, the wiki's and the log's, best first (`byBestWay`). */
export function factionWaysWithLog(x: WaysInput): FactionWay[] {
  const wiki = factionWays(x)
  const log = x.log ?? []
  if (log.length === 0) return wiki
  const rank = x.rank ?? {}
  const bySeen = new Map(log.map((k) => [gapMobKey(k.mob), k.seen]))
  const marked = wiki.map((w) => {
    const seen = w.kind === 'mob' ? bySeen.get(gapMobKey(w.name)) : undefined
    return seen === undefined ? w : { ...w, seen }
  })
  const wikiMobs = x.wikiMobs ?? new Set(x.kills.map((k) => gapMobKey(k.mob)))
  const own = logOnlyKills(log, wikiMobs)
    .map((k) => logWay(k, x.toMax, rank))
    .filter((w) => x.clean !== true || w.loss === undefined)
  return own.length === 0 ? marked : [...marked, ...own].sort(byBestWay)
}

/** The ways the Faction Planner can plan: the wiki's. A kill only the log saw has no wiki page to count from. */
export function plannableWays(ways: readonly FactionWay[]): FactionWay[] {
  return ways.filter((w) => w.logOnly !== true)
}

/**
 * How many ways the faction has before any filter: its raising quests, the wiki's raising mobs (one per name), and the
 * log's raising mobs no wiki page lists. 0 is "no known way to raise this"; more than the list shows is a count the
 * filters hide.
 */
export function waysBeforeFilters(x: { quests: number; wikiMobs: ReadonlySet<string>; log?: readonly LogKill[] }): number {
  return x.quests + x.wikiMobs.size + logOnlyKills(x.log, x.wikiMobs).length
}

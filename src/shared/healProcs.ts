// THE HEALING METER WITHOUT ITS PROCS AND CLICKS (owner, 2026-12-22: "make our apps have as many
// (reasonable) features"; W4 of the 2026-12-22 competitor scan; and "Can we track as clicky?";
// requirements/healing-meter.md).
//
// The meter counts cast heals by default. A heal of yours that no cast line of yours explains (a
// weapon's lifetap strike, a proc buff's heal, a poison's tap) is a proc, and one by an instant
// clicky your inventory dump says you hold is a click; each line is judged once by the engine
// (`engine/crates/fold/src/combat/healorigin.rs`). Procs stay out of the rows until the "+ Procs"
// chip is on, clicks until the "+ Clicks" chip is on. The engine states every answer: each row as
// it always was, and beside it the row's figures without its procs (`withoutProcs`), without its
// clicks (`withoutClicks`) and, with both, its casts alone (`castsOnly`), its lanes marked
// `origin`. This file picks one; it derives no figure the engine did not state, except the sums and
// the bar widths over the rows it keeps.
//
// IN SHARED, NOT THE RENDERER, because summing and ranking domain rows is aggregation, which the
// renderer may not do (config/eslint/eslint.domainMunging.mjs). Both heal surfaces (the Combat
// tab's Healing view and the heal overlay) call it in front of `meterScope.scopeHealing`.

import type { HealRowFigures, HealSourceView, HealSpellView, HealingView } from './combat'

/** Which of the two chips are on. Casts always show. */
export interface HealShown {
  procs: boolean
  clicks: boolean
}

/** Casts only: both chips off, the meter's default. */
export const CASTS_ONLY: HealShown = { procs: false, clicks: false }

/**
 * What a heal overlay counts in: its own chips where it has pressed them (`OverlayConfig.healProcs`,
 * `healClicks`), the Combat tab's choice where it has not (owner, 2026-12-22).
 */
export function overlayHealShown(cfg: { healProcs?: boolean; healClicks?: boolean } | null | undefined, tab: HealShown): HealShown {
  return { procs: cfg?.healProcs ?? tab.procs, clicks: cfg?.healClicks ?? tab.clicks }
}

/** Is this lane a proc's? */
export function isProcLane(s: Pick<HealSpellView, 'origin'>): boolean {
  return s.origin === 'proc'
}

/** Is this lane a held instant clicky's? */
export function isClickLane(s: Pick<HealSpellView, 'origin'>): boolean {
  return s.origin === 'click'
}

/** How many heal lines of the rows a figure leaves out (0 where the row states none). */
function linesLeftOut(healing: Pick<HealingView, 'healers'> | undefined, figures: (h: HealSourceView) => HealRowFigures | undefined): number {
  if (!healing) return 0
  return healing.healers.reduce((n, h) => {
    const w = figures(h)
    return n + (w ? h.count - w.count : 0)
  }, 0)
}

/** How many heal lines of this model are procs: the "+ Procs" chip's count. 0 on a view stored
 *  before the split, which has no `withoutProcs` anywhere. */
export function healProcCount(healing: Pick<HealingView, 'healers'> | undefined): number {
  return linesLeftOut(healing, (h) => h.withoutProcs)
}

/** How many heal lines of this model are clicks: the "+ Clicks" chip's count. */
export function healClickCount(healing: Pick<HealingView, 'healers'> | undefined): number {
  return linesLeftOut(healing, (h) => h.withoutClicks)
}

/** The figures a row stands on with these lines hidden; the row's own when it hides nothing. */
function figuresFor(h: HealSourceView, hideProcs: boolean, hideClicks: boolean): HealRowFigures | undefined {
  if (hideProcs && hideClicks) return h.castsOnly ?? h.withoutProcs
  if (hideProcs) return h.withoutProcs
  if (hideClicks) return h.withoutClicks
  return undefined
}

/** A lane stays unless its kind is hidden. */
function laneShown(s: HealSpellView, hideProcs: boolean, hideClicks: boolean): boolean {
  return !(hideProcs && isProcLane(s)) && !(hideClicks && isClickLane(s))
}

/**
 * The "without" figures of what stays shown, restated against the row as shown: with clicks hidden,
 * the row without its procs is its casts alone, and the other way round.
 */
function stillShown(h: HealSourceView, hideProcs: boolean, hideClicks: boolean): Pick<HealSourceView, 'withoutProcs' | 'withoutClicks'> {
  const out: Pick<HealSourceView, 'withoutProcs' | 'withoutClicks'> = {}
  const procs = !hideProcs && h.withoutProcs ? (hideClicks ? h.castsOnly : h.withoutProcs) : undefined
  const clicks = !hideClicks && h.withoutClicks ? (hideProcs ? h.castsOnly : h.withoutClicks) : undefined
  if (procs) out.withoutProcs = procs
  if (clicks) out.withoutClicks = clicks
  return out
}

/**
 * One row as `shown` asks, or null when nothing of it is left. A row hides a kind only where the
 * engine stated its figures without it. What stays shown keeps its "without" figure (`stillShown`),
 * so the healer's hover can still say how much of it is procs or clicks.
 */
function rowShown(h: HealSourceView, shown: HealShown): HealSourceView | null {
  const { withoutProcs, withoutClicks, castsOnly: _castsOnly, ...row } = h
  const hideProcs = !shown.procs && withoutProcs !== undefined
  const hideClicks = !shown.clicks && withoutClicks !== undefined
  const w = figuresFor(h, hideProcs, hideClicks)
  if (!w) return h
  if (w.count === 0 && h.absorbedTotal === 0 && h.unstatedCount === 0) return null
  const lanes = h.spells.filter((s) => laneShown(s, hideProcs, hideClicks))
  const top = Math.max(1, ...lanes.map((s) => s.total))
  return {
    ...row,
    ...w,
    // Stated even when absent: the hidden lines' smallest heal is not the row's without them.
    min: w.min,
    // Every heal rate divides by the one segment length, so the ratio is exact.
    hps: h.total > 0 ? (h.hps * w.total) / h.total : 0,
    spells: lanes.map((s) => ({ ...s, pct: (s.total / top) * 100 })),
    ...stillShown(h, hideProcs, hideClicks)
  }
}

/** The engine's row order: total, then count, then name. */
function byTotal(a: HealSourceView, b: HealSourceView): number {
  return b.total - a.total || b.count - a.count || a.name.localeCompare(b.name)
}

/** Does `shown` hide anything this model has? */
function hidesAny(healing: HealingView, shown: HealShown): boolean {
  return (!shown.procs && healProcCount(healing) > 0) || (!shown.clicks && healClickCount(healing) > 0)
}

/**
 * THE MODEL THE METER SHOWS: `healing` itself, by reference, while nothing it has is hidden, so a
 * model with no proc or click builds exactly the object it built before. Otherwise every row stands
 * on its figures without what is hidden, a row of nothing else leaves, and the rows, bar widths and
 * headline sums are taken again over what is left. Absorption, the mitigation counts and enemy
 * healing are untouched: no proc or click is in them.
 */
export function healingShown<T extends HealingView>(healing: T | undefined, shown: HealShown): T | undefined {
  if (healing === undefined || !hidesAny(healing, shown)) return healing
  const healers = healing.healers.map((h) => rowShown(h, shown)).filter((h): h is HealSourceView => h !== null).sort(byTotal)
  const top = Math.max(1, ...healers.map((h) => h.total))
  const ranked = healers.map((h) => ({ ...h, pct: (h.total / top) * 100 }))
  const total = ranked.reduce((n, h) => n + h.total, 0)
  const absorbedTotal = ranked.reduce((n, h) => n + h.absorbedTotal, 0)
  return {
    ...healing,
    healers: ranked,
    total,
    hps: healing.total > 0 ? (healing.hps * total) / healing.total : 0,
    restoredTotal: total - absorbedTotal,
    absorbedTotal,
    overheal: ranked.reduce((n, h) => n + h.overheal, 0)
  }
}

/** `healingShown` over a whole segment: the segment itself, by reference, when its healing model
 *  is unchanged, so the damage dimensions never see a new object. */
export function withHealingShown<S extends { healing: HealingView }>(seg: S, shown: HealShown): S {
  const healing = healingShown(seg.healing, shown)
  return healing === seg.healing || healing === undefined ? seg : { ...seg, healing }
}

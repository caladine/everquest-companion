// THE HEALING METER WITHOUT ITS PROCS (owner, 2026-12-22: "make our apps have as many (reasonable)
// features"; W4 of the 2026-12-22 competitor scan; requirements/healing-meter.md).
//
// The meter counts cast heals by default. A heal of yours that no cast line of yours explains (a
// weapon's lifetap strike, a proc buff's heal, a poison's tap) is a proc, judged once per line by
// the engine (`engine/crates/fold/src/combat/healorigin.rs`), and stays out of the rows until the
// "+ Procs" chip is on. The engine sends both answers: every row as it always was, and, on a row
// that has procs, `withoutProcs` (its figures without them) beside lanes marked `origin: 'proc'`.
// This file picks one of the two; it derives no figure the engine did not state, except the sums
// and the bar widths over the rows it keeps.
//
// IN SHARED, NOT THE RENDERER, because summing and ranking domain rows is aggregation, which the
// renderer may not do (config/eslint/eslint.domainMunging.mjs). Both heal surfaces (the Combat
// tab's Healing view and the heal overlay) call it in front of `meterScope.scopeHealing`.

import type { HealSourceView, HealSpellView, HealingView } from './combat'

/** Is this lane a proc's? A 'click' lane is the player's own use of an item and stays in. */
export function isProcLane(s: Pick<HealSpellView, 'origin'>): boolean {
  return s.origin === 'proc'
}

/** How many heal lines of this model are procs: the "+ Procs" chip's count. 0 on a view stored
 *  before the split, which has no `withoutProcs` anywhere. */
export function healProcCount(healing: Pick<HealingView, 'healers'> | undefined): number {
  if (!healing) return 0
  return healing.healers.reduce((n, h) => n + (h.withoutProcs ? h.count - h.withoutProcs.count : 0), 0)
}

/** One row with its procs taken out, or null when nothing of it is left. */
function rowWithoutProcs(h: HealSourceView): HealSourceView | null {
  const { withoutProcs: w, ...row } = h
  if (!w) return h
  if (w.count === 0 && h.absorbedTotal === 0 && h.unstatedCount === 0) return null
  const lanes = h.spells.filter((s) => !isProcLane(s))
  const top = Math.max(1, ...lanes.map((s) => s.total))
  return {
    ...row,
    ...w,
    // Stated even when absent: the procs' smallest heal is not the row's without them.
    min: w.min,
    // Every heal rate divides by the one segment length, so the ratio is exact.
    hps: h.total > 0 ? (h.hps * w.total) / h.total : 0,
    spells: lanes.map((s) => ({ ...s, pct: (s.total / top) * 100 }))
  }
}

/** The engine's row order: total, then count, then name. */
function byTotal(a: HealSourceView, b: HealSourceView): number {
  return b.total - a.total || b.count - a.count || a.name.localeCompare(b.name)
}

/**
 * THE MODEL THE METER SHOWS: `healing` itself, by reference, while procs are shown or there are
 * none, so a model with no proc builds exactly the object it built before. Otherwise every row
 * stands on its figures without procs, a row of nothing but procs leaves, and the rows, bar widths
 * and headline sums are taken again over what is left. Absorption, the mitigation counts and enemy
 * healing are untouched: no proc is in them.
 */
export function healingShown<T extends HealingView>(healing: T | undefined, showProcs: boolean): T | undefined {
  if (healing === undefined || showProcs || healProcCount(healing) === 0) return healing
  const healers = healing.healers.map(rowWithoutProcs).filter((h): h is HealSourceView => h !== null).sort(byTotal)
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
export function withHealingShown<S extends { healing: HealingView }>(seg: S, showProcs: boolean): S {
  const healing = healingShown(seg.healing, showProcs)
  return healing === seg.healing || healing === undefined ? seg : { ...seg, healing }
}

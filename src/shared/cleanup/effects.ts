// cleanup/effects.ts — WHAT WOULD BE LOST WITH AN ITEM'S EFFECTS (fork #59; the owner: "you don't need healing 2 if you
// have healing 3"): each effect is had when an item you wear or keep, or a socketed exaltation, gives the same kind of
// effect of the same family at least as high. Ranks are planner/effectRank.ts's. Pure.

import type { ClassAbbr } from '../classCombo'
import { usableBy } from '../planner/bisSheet'
import { kindEffectOf } from '../planner/effectRank'
import type { GearRow } from '../planner/gear'
import { socketTypeOf } from '../planner/normalize'

export interface ItemFx {
  name: string
  family: string
  tier: number
  /** the socket kind it goes in, or its own kind when none takes it */
  type: string
  /** it can be saved as an exaltation, from this +N */
  saveAt?: number
  /** the classes it can help, when the spell list proves a limit */
  classes?: readonly ClassAbbr[]
}

const NO_EFFECT = /^(?:none|unknown)$/i

export function effectsOf(row: GearRow | undefined): ItemFx[] {
  const out: ItemFx[] = []
  for (const e of row?.effects ?? []) {
    if (NO_EFFECT.test(e.name.trim())) continue
    const k = kindEffectOf(e)
    const socket = socketTypeOf(e.kind)
    const saves = e.socket !== undefined && e.hasteLocked !== true
    out.push({ name: e.name, family: k.family, tier: k.tier, type: socket ?? e.kind, ...(saves ? { saveAt: e.tierRequired ?? 0 } : {}), ...(k.benefit === undefined ? {} : { classes: k.benefit.classes }) })
  }
  return out
}

/** An item or exaltation that gives an effect and stays. */
export interface FxHolder {
  id: string
  name: string
  fx: ItemFx
  /** an exaltation in no item: it covers, but is not in use */
  loose?: true
}

export interface FxSource {
  id: string
  name: string
  row: GearRow
  loose?: true
}

export function fxHolders(from: readonly FxSource[], classes: readonly ClassAbbr[], deity: string | null): FxHolder[] {
  const mine = from.filter((s) => usableBy(s.row, classes, deity))
  return mine.flatMap((s) => effectsOf(s.row).filter((e) => s.loose !== true || e.saveAt !== undefined).map((fx) => ({ id: s.id, name: s.name, fx, ...(s.loose === true ? { loose: true as const } : {}) })))
}

/** The best that gives this effect as high or higher, one in use before a loose one; undefined when nothing does. */
export function coveredBy(fx: ItemFx, holders: readonly FxHolder[], self: string): FxHolder | undefined {
  let best: FxHolder | undefined
  for (const h of holders) {
    if (h.id === self || h.fx.type !== fx.type || h.fx.family !== fx.family || h.fx.tier < fx.tier) continue
    if (best === undefined || Number(best.loose === true) > Number(h.loose === true) || (best.loose === h.loose && h.fx.tier > best.fx.tier)) best = h
  }
  return best
}

/** "Improved Healing III" -> "Improved Healing" */
export const familyWords = (name: string): string => name.replace(/ [IVX]+$/, '')

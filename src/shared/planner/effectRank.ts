// planner/effectRank.ts — HOW ONE EFFECT RANKS AGAINST ANOTHER: the family it belongs to and where in the ladder it sits.
// Moved out of the renderer's exaltation audit (character/exaltationAudit.ts, which re-exports the type) when the
// Inventory tab's Cleanup came to ask the same question (fork #59): one rule, two askers. Pure.

import type { FocusBenefit, GearEffect } from './gear'

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 }

/** One effect ranked for comparison — an UNRANKED effect keeps tier 0: socketable, never "better". */
export interface KindEffect {
  family: string
  tier: number
  effect: string
  detail?: string
  /** who it can help, when the spell list proves a limit (`GearEffect.benefit`) */
  benefit?: FocusBenefit
}

/** The trailing I..X off an effect's name, the spelling the wiki uses for every ranked line. */
export function romanRank(name: string): { family: string; tier: number } | null {
  const m = /^(.+?)\s+([IVX]+)$/.exec(name.trim())
  const tier = m ? ROMAN[m[2]] : undefined
  return m && tier !== undefined ? { family: m[1].toLowerCase(), tier } : null
}

/** One effect line as a comparable: the corpus rank first, the roman fallback, tier 0 last. */
export function kindEffectOf(e: GearEffect): KindEffect {
  const ranked = e.family !== undefined && e.familyTier !== undefined ? { family: e.family.toLowerCase(), tier: e.familyTier } : romanRank(e.name)
  return {
    family: ranked?.family ?? e.name.trim().toLowerCase(),
    tier: ranked?.tier ?? 0,
    effect: e.name,
    ...(e.detail === undefined ? {} : { detail: e.detail }),
    ...(e.benefit === undefined ? {} : { benefit: e.benefit })
  }
}

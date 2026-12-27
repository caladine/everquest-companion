// cleanup/offers.ts — WHAT THE CLEANUP SETTINGS OFFER (fork #59): the tradeskills, expansions, zones and exaltations the held
// items really have, with how many each, so no choice there does nothing. Pure.

import { ERA_LABEL, ERA_ORDER, type Era } from '../planner/era'
import type { Tradeskill } from '../tradeskills'
import { TRADESKILLS } from '../tradeskills'
import { effectsOf, familyWords } from './effects'
import type { CleanRow } from './rows'
import type { CleanupWorld } from './types'

export interface CleanupOffers {
  /** the tradeskills an item here is a material of: the ones with no level first, then the most items */
  skills: readonly { skill: Tradeskill; count: number; log: number | undefined }[]
  eras: readonly { era: Era; label: string; count: number }[]
  /** stored key -> the words it is shown in */
  zones: ReadonlyMap<string, string>
  effects: ReadonlyMap<string, string>
}

const add = <K>(m: Map<K, number>, k: K): void => void m.set(k, (m.get(k) ?? 0) + 1)

const byWords = (m: Map<string, string>): Map<string, string> => new Map([...m].sort((a, b) => a[1].localeCompare(b[1])))

const skillsOf = (r: CleanRow): Set<string> => new Set((r.facts.look?.purposes ?? []).filter((x) => x.kind === 'recipe').map((x) => x.name))

/** `logged`: the log's own level in a tradeskill, whatever the player set. */
export function cleanupOffers(rows: readonly CleanRow[], world: Pick<CleanupWorld, 'factsOf' | 'skill' | 'rules'>, logged: (t: Tradeskill) => number | undefined): CleanupOffers {
  const skills = new Map<string, number>()
  const eras = new Map<Era, number>()
  const zones = new Map<string, string>()
  const effects = new Map<string, string>()
  const seen = new Set<string>()
  for (const r of rows) {
    const { row } = r.facts.copies[0]
    for (const e of effectsOf(row)) effects.set(e.family, familyWords(e.name))
    if (seen.has(r.base)) continue
    seen.add(r.base)
    for (const p of skillsOf(r)) add(skills, p)
    const f = world.factsOf(r.item)
    for (const e of f?.eras ?? []) add(eras, e)
    for (const z of f?.cleanup?.zones ?? []) zones.set(z.toLowerCase(), z)
  }
  const known = (t: Tradeskill): number => (world.skill(t) === undefined ? 0 : 1)
  return {
    skills: TRADESKILLS.filter((t) => skills.has(t) || world.rules.skills.has(t))
      .map((skill) => ({ skill, count: skills.get(skill) ?? 0, log: logged(skill) }))
      .sort((a, b) => known(a.skill) - known(b.skill) || b.count - a.count),
    eras: ERA_ORDER.filter((e) => eras.has(e) || world.rules.eras.has(e)).map((era) => ({ era, label: ERA_LABEL[era], count: eras.get(era) ?? 0 })),
    zones: byWords(zones),
    effects: byWords(effects)
  }
}

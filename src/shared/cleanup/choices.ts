// cleanup/choices.ts — THE PLAYER'S CLEANUP SETTINGS AND DONE MARKS AS STORED STRINGS (fork #59), one set a character
// (lib/characterMarks.ts lowercases them): `skill:tailoring=188`, `keep:quests`, `era:kunark`, `zone:plane of hate`,
// `effect:burning affliction`, `class:pal`, `done:<export time>|<row id>`. Pure.

import { isClassAbbr, type ClassAbbr } from '../classCombo'
import { ERA_ORDER, type Era } from '../planner/era'
import { TRADESKILLS, type Tradeskill } from '../tradeskills'
import type { CleanupRules } from './types'

export type KeepSwitch = 'quests' | 'trade' | 'raid'

export type ChoiceKind = 'era' | 'zone' | 'effect' | 'class'

export const NO_RULES: CleanupRules = { skills: new Map(), quests: false, trade: false, raid: false, eras: new Set(), zones: new Set(), effects: new Set(), classes: [] }

const valuesOf = (keys: Iterable<string>, kind: string): string[] => [...keys].filter((k) => k.startsWith(`${kind}:`)).map((k) => k.slice(kind.length + 1))

function skillsOf(keys: Iterable<string>): Map<Tradeskill, number | 'no'> {
  const out = new Map<Tradeskill, number | 'no'>()
  for (const v of valuesOf(keys, 'skill')) {
    const at = v.lastIndexOf('=')
    const skill = TRADESKILLS.find((t) => t.toLowerCase() === v.slice(0, at))
    const level = v.slice(at + 1)
    if (skill !== undefined && (level === 'no' || /^\d+$/.test(level))) out.set(skill, level === 'no' ? 'no' : Number(level))
  }
  return out
}

export function readRules(keys: ReadonlySet<string>): CleanupRules {
  const classes = valuesOf(keys, 'class').map((c) => c.toUpperCase()).filter((c): c is ClassAbbr => isClassAbbr(c))
  return {
    skills: skillsOf(keys),
    quests: keys.has('keep:quests'),
    trade: keys.has('keep:trade'),
    raid: keys.has('keep:raid'),
    eras: new Set(valuesOf(keys, 'era').filter((e): e is Era => (ERA_ORDER as readonly string[]).includes(e))),
    zones: new Set(valuesOf(keys, 'zone')),
    effects: new Set(valuesOf(keys, 'effect')),
    classes
  }
}

/** Any "always keep" setting that names an item by what it is. */
export const hasKeepRules = (r: CleanupRules): boolean => r.raid || r.eras.size + r.zones.size + r.effects.size > 0

/** One tradeskill's level set; null: back to what the log says. */
export function withSkill(keys: readonly string[], skill: Tradeskill, level: number | 'no' | null): string[] {
  const at = `skill:${skill.toLowerCase()}=`
  const rest = keys.filter((k) => !k.startsWith(at))
  return level === null ? rest : [...rest, `${at}${String(level)}`]
}

/** One key pressed on or off. */
export function withKey(keys: readonly string[], key: string): string[] {
  const k = key.toLowerCase()
  return keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k]
}

const stamp = (exportAt: string): string => `${exportAt.toLowerCase()}|`

/** The rows marked done since this export. */
export function doneSince(keys: Iterable<string>, exportAt: string): ReadonlySet<string> {
  const at = stamp(exportAt)
  return new Set(valuesOf(keys, 'done').filter((v) => v.startsWith(at)).map((v) => v.slice(at.length)))
}

/** A row pressed Done, or back; marks from older exports go with it. */
export function withDone(keys: readonly string[], exportAt: string, id: string): string[] {
  const at = `done:${stamp(exportAt)}`
  return withKey(keys.filter((k) => !k.startsWith('done:') || k.startsWith(at)), `${at}${id}`)
}

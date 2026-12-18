// shared/succorSpells.ts — THE SPELLS THAT PUT YOU AT THE ZONE'S SUCCOR POINT (fork #42 round 2, owner 2026-12-18:
// "when you succor, you end up at a specific X/Y/Z. When you change diffiuclty, you end up at the succor point";
// "sure we can include the 'hack' of doing a change difficulty to fake succur (or the user can cast lesser succur
// ritgh?) maybe add options they can include like 'include succur tricks'").
//
// The table is the spell corpus's own rows (src/main/data/spells.json) whose effect sends you to a safe spot in the
// zone you stand in: "Teleports your group to a safe location in the current zone" (Lesser Succor, Lesser Evacuate),
// "Evacuate to -1,-1,-1 in same zone" (Egress, Abscond), "Evacuate to -150,-1,-1 in same zone" (Succor, Evacuate).
// Pinned against the corpus by tests/succorSpells.test.mts, so a delta that changes a class, level or cast time turns it
// red. LEFT OUT: Levant (Necromancer 55), whose effect is "Evacuate to specific location (See the travel guide) in same
// zone": not the succor point the wiki states. The named-zone succors and evacuates (`Succor: East Karana`,
// `Evacuate: Fay`) are ports and live in main/zonePorts.ts.
//
// WHO HAS ONE: the Rituals tab rule the route's ports use (worldMap/routePorts.ritualHas): the spellbook export when
// there is one, else the druid and wizard classes the log has seen the character play, at its stated level. Pure.

import { spellCanonKey } from './spellKey'
import type { RitualSource } from './worldMap/routePorts'
import type { SpellbookSnapshot } from './outputs/spellbook'

/** One spell that lands you at the succor point of the zone you stand in. */
export interface SuccorSpell {
  name: string
  cls: 'DRU' | 'WIZ'
  level: number
  /** cast time, ms, as the corpus states it (Quick Evacuation AA shortens it; not counted) */
  castMs: number
  /** recast, ms */
  recastMs: number
  /** the whole group goes, or only the caster */
  group: boolean
}

/** The corpus rows, quickest cast first within a class (spells.json, 2026-12-18). */
export const SUCCOR_SPELLS: readonly SuccorSpell[] = [
  { name: 'Lesser Succor', cls: 'DRU', level: 18, castMs: 10500, recastMs: 1500, group: true },
  { name: 'Egress', cls: 'DRU', level: 52, castMs: 5000, recastMs: 10000, group: false },
  { name: 'Succor', cls: 'DRU', level: 57, castMs: 9000, recastMs: 2250, group: true },
  { name: 'Lesser Evacuate', cls: 'WIZ', level: 18, castMs: 10500, recastMs: 1500, group: true },
  { name: 'Abscond', cls: 'WIZ', level: 52, castMs: 5000, recastMs: 10000, group: false },
  { name: 'Evacuate', cls: 'WIZ', level: 57, castMs: 9000, recastMs: 2250, group: true }
]

/** The corpus effect text that marks a spell as one of these (the test's way of finding them all). */
export const SAME_ZONE_EVAC = /safe location in the current zone|Evacuate to -?\d+,-?\d+,-?\d+ in same\b/i

export interface SuccorSpellInput {
  book: SpellbookSnapshot | null
  /** every class the log has seen the character play (three-letter codes) */
  classes: readonly string[]
  level: number | null
}

/** The succor spells the character has, quickest cast first, and what that rests on. */
export function succorSpellsFor(inp: SuccorSpellInput): { spells: SuccorSpell[]; source: RitualSource } {
  const byCast = (a: SuccorSpell, b: SuccorSpell): number => a.castMs - b.castMs || Number(b.group) - Number(a.group)
  if (inp.book !== null) {
    const book = new Set(inp.book.names.map(spellCanonKey))
    return { spells: SUCCOR_SPELLS.filter((s) => book.has(spellCanonKey(s.name))).sort(byCast), source: { kind: 'book', at: inp.book.at } }
  }
  const classes = [...new Set(inp.classes)].filter((c) => c === 'DRU' || c === 'WIZ').sort()
  if (classes.length === 0 || inp.level === null) return { spells: [], source: { kind: 'none' } }
  const level = inp.level
  return { spells: SUCCOR_SPELLS.filter((s) => classes.includes(s.cls) && s.level <= level).sort(byCast), source: { kind: 'classes', classes, level } }
}

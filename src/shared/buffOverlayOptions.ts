// buffOverlayOptions.ts — the Buffs overlay's two saved options (fork PR #37), one pure step after
// the permanent and allow-list filters (BuffsOverlay.tsx `drawnRows`).
//
// "Only show my buffs" (`selfOnly`) drops every row on another target (a pet, a group mate).
// "Show checked buffs when missing" (`showMissing`) adds a reminder row, red at 0s, for each spell
// line checked on the Buffs tab that is not where it can land. It needs the allow-list's opt-in
// mode: with the mode off nothing is checked, so nothing can be missing.
//
// WHERE A BUFF CAN LAND decides where it is missing from. A buff that can land on you is missing
// when it is not on you (the same buff on your pet does not count). A buff the catalog lands only on
// a pet (`BuffStat.petOnly`, the engine's read of the `Pet` / `Summoned Pet` target: Burnout) is
// missing from each pet of yours that does not have it, drawn in that pet's block; with no pet of
// yours in the model it is not missing from anything, and it is never missing on you.
//
// Like the permanent and allow-list filters this is DISPLAY only: it reads the model's snapshot and
// never writes to it, so the tracked buffs and the learned durations are untouched.
import { buffAllowAllowed, type BuffAllowPrefs } from './buffAllow'
import type { ActiveBuff, BuffsSnap } from './buffTypes'
import { entityKeyOf, timerNameKey, type BuffTimerRow } from './buffTimers'

/** The spell lines one active instance could be: a family counts for each of its candidates. */
function linesOf(buff: ActiveBuff): string[] {
  return (buff.candidates ?? [buff.spell]).map(timerNameKey)
}

interface Holder {
  target: string
  lines: Set<string>
}

/**
 * Who holds what: you, and each pet of yours. A pet is a target the model bound as summoned or
 * charmed, or one carrying a pet-only buff (only a pet can).
 */
function holders(buffs: BuffsSnap, petOnly: ReadonlySet<string>): { self: Set<string>; pets: Map<string, Holder> } {
  const self = new Set<string>()
  const pets = new Map<string, Holder>()
  for (const buff of buffs.active) {
    const lines = linesOf(buff)
    if (buff.self) {
      for (const k of lines) self.add(k)
      continue
    }
    const isPet = buff.disposition === 'summoned' || buff.disposition === 'charmed' || lines.some((k) => petOnly.has(k))
    if (!isPet || buff.target == null) continue
    const key = entityKeyOf(buff.target)
    const pet = pets.get(key) ?? { target: buff.target, lines: new Set<string>() }
    for (const k of lines) pet.lines.add(k)
    pets.set(key, pet)
  }
  return { self, pets }
}

function reminder(key: string, name: string, on?: { targetKey: string; target: string }): BuffTimerRow {
  const where = on ? { group: 'target' as const, target: on.target, targetKey: on.targetKey } : { group: 'self' as const }
  return {
    id: `missing:${on?.targetKey ?? 'self'}:${key}`, name, kind: 'buff', ...where,
    missing: true, mode: 'countdown', startedTs: 0, durationMs: 0
  }
}

/**
 * The reminder rows, one per checked beneficial line of this character's roster (`buffs.stats`) and
 * per place it can land and is not. Presence is read from the model (`buffs.active`), not from
 * `shown`, so a buff hidden for display (a permanent one, with the perm chip off) is never missing.
 */
function missingRows(buffs: BuffsSnap, prefs: BuffAllowPrefs): BuffTimerRow[] {
  const checked = new Map<string, { name: string; petOnly: boolean }>()
  for (const stat of Object.values(buffs.stats)) {
    const key = timerNameKey(stat.spell)
    if (stat.cls !== 'buff' || checked.has(key) || !buffAllowAllowed(prefs, key)) continue
    checked.set(key, { name: stat.spell, petOnly: stat.petOnly === true })
  }
  const petOnly = new Set([...checked].filter(([, c]) => c.petOnly).map(([k]) => k))
  const { self, pets } = holders(buffs, petOnly)
  const out: BuffTimerRow[] = []
  for (const [key, c] of checked) {
    if (!c.petOnly) {
      if (!self.has(key)) out.push(reminder(key, c.name))
      continue
    }
    for (const [targetKey, pet] of pets) {
      if (!pet.lines.has(key)) out.push(reminder(key, c.name, { targetKey, target: pet.target }))
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Put each reminder at the head of its own block: yours ahead of your rows, a pet's ahead of that
 * pet's first row (or after the last target row when the pet has none drawn). A buff that is already
 * gone is the soonest to need a recast, which is where the flat "time left" sort (`compareRows`,
 * ends at 0) puts them too, so both arrangements read the same.
 */
function placeReminders(rows: BuffTimerRow[], missing: BuffTimerRow[]): BuffTimerRow[] {
  const out = [...missing.filter((r) => r.group === 'self'), ...rows]
  for (const r of missing) {
    if (r.group !== 'target') continue
    const at = out.findIndex((row) => row.group === 'target' && row.targetKey === r.targetKey && row.missing !== true)
    if (at < 0) out.push(r)
    else out.splice(at, 0, r)
  }
  return out
}

/** `shown` with the two options applied. Both off (the shipped answer) returns `shown` itself. */
export function applyBuffOverlayOptions(shown: BuffTimerRow[], buffs: BuffsSnap, prefs: BuffAllowPrefs): BuffTimerRow[] {
  const selfOnly = prefs.selfOnly === true
  const rows = selfOnly ? shown.filter((row) => row.group === 'self') : shown
  if (!prefs.optIn || prefs.showMissing !== true) return rows
  const missing = missingRows(buffs, prefs).filter((r) => !selfOnly || r.group === 'self')
  if (missing.length === 0) return rows
  return placeReminders(rows, missing)
}

/** The rows that are running: the overlay header's count, which leaves the reminders out. */
export function runningRowCount(rows: readonly BuffTimerRow[]): number {
  return rows.reduce((n, row) => (row.missing === true ? n : n + 1), 0)
}

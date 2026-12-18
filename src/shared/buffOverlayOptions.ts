// buffOverlayOptions.ts — the Buffs overlay's two saved options (fork PR #37), one pure step after
// the permanent and allow-list filters (BuffsOverlay.tsx `drawnRows`).
//
// "Only show my buffs" (`selfOnly`) drops every row on another target (a pet, a group mate).
// "Show checked buffs when missing" (`showMissing`) adds a reminder row, red at 0s, for each spell
// line checked on the Buffs tab that is not on you now. It needs the allow-list's opt-in mode: with
// the mode off nothing is checked, so nothing can be missing.
//
// Like the permanent and allow-list filters this is DISPLAY only: it reads the model's snapshot and
// never writes to it, so the tracked buffs and the learned durations are untouched.
import { buffAllowAllowed, type BuffAllowPrefs } from './buffAllow'
import type { BuffsSnap } from './buffTypes'
import { timerNameKey, type BuffTimerRow } from './buffTimers'

/**
 * The reminder rows: one per checked beneficial line of this character's roster (`buffs.stats`)
 * that is not up ON YOU. Presence is read from the model (`buffs.active`), not from `shown`, so a
 * buff hidden for display (a permanent one, with the perm chip off) is never called missing; a
 * family row counts for each line it could be; the same buff on your pet does not count for you.
 */
function missingRows(buffs: BuffsSnap, prefs: BuffAllowPrefs): BuffTimerRow[] {
  const present = new Set<string>()
  for (const buff of buffs.active) {
    if (!buff.self) continue
    for (const name of buff.candidates ?? [buff.spell]) present.add(timerNameKey(name))
  }
  const out = new Map<string, BuffTimerRow>()
  for (const stat of Object.values(buffs.stats)) {
    const key = timerNameKey(stat.spell)
    if (stat.cls !== 'buff' || out.has(key) || present.has(key) || !buffAllowAllowed(prefs, key)) continue
    out.set(key, {
      id: `missing:${key}`, name: stat.spell, kind: 'buff', group: 'self',
      missing: true, mode: 'countdown', startedTs: 0, durationMs: 0
    })
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * `shown` with the two options applied. Both off (the shipped answer) returns `shown` itself.
 *
 * The reminders LEAD the self block: a buff that is already gone is the soonest to need a recast,
 * which is where the flat "time left" sort (`compareRows`, ends at 0) puts them too, so both
 * arrangements read the same.
 */
export function applyBuffOverlayOptions(shown: BuffTimerRow[], buffs: BuffsSnap, prefs: BuffAllowPrefs): BuffTimerRow[] {
  const rows = prefs.selfOnly === true ? shown.filter((row) => row.group === 'self') : shown
  if (!prefs.optIn || prefs.showMissing !== true) return rows
  const missing = missingRows(buffs, prefs)
  if (missing.length === 0) return rows
  return [...missing, ...rows]
}

/** The rows that are running: the overlay header's count, which leaves the reminders out. */
export function runningRowCount(rows: readonly BuffTimerRow[]): number {
  return rows.reduce((n, row) => (row.missing === true ? n : n + 1), 0)
}

// spellSwapGain.ts - WHAT A PLAYER GAINS BY CHANGING ONE SPELL FOR A NEWER ONE OF ITS LINE, IN A FEW WORDS.
//
// The owner (2026-12-27), on a change the Suggested set offered: "malosi is suggesting to be replaced (apparently
// with malo) which has no benefit that i can see really". Whether a newer spell replaces an older one at all is
// `spellWholeWorth.ts`. This says what the change is for on its row, in place of "newer spell": the stats that differ
// ("STA 40 to 50", "adds AC 22", "no ATK"), then a shorter cast and a longer run. What it compares is what the pages
// state for both spells, read at the level asked: the amounts, the cast time and how long it lasts. Buffs and debuffs
// only: a heal or a nuke is ranked by the tables, and its row keeps "newer spell".
//
// Pure. Tests: tests/spellSwapGain.test.mts.

import type { UnlockSpell } from './levelUnlocks'
import { rampAt, spellStatLabel, type SpellStatGrant } from './spellStats'

/** A buff or a debuff: what it states stays on its target, so two of them compare stat for stat. A heal's "HP 20" is a cast's size, and a nuke's is its damage: the tables rank those, not this. */
const kept = (s: UnlockSpell): boolean => s.upgradeCategory === 'buff' || s.upgradeCategory === 'debuff'

/** The words when nothing the pages state differs: the app cannot name the gain. */
export const NEWER_SPELL = 'newer spell'

/** A cast this much shorter is worth a word. */
const CAST_GAIN_MS = 500
/** A spell that lasts this many times longer is worth a word. */
const LASTS_GAIN = 1.2
/** The most stat changes one row names. */
const STATS_SAID = 3

interface Amount {
  label: string
  n: number
  unit: string
}

/** What a spell gives or takes at the level, by stat: the size, sign dropped (a debuff's 60 is 60 off). */
function amounts(s: UnlockSpell, level: number): Map<string, Amount> {
  const out = new Map<string, Amount>()
  const grants: readonly SpellStatGrant[] = s.recourse?.grants ?? s.grants ?? []
  for (const g of grants) {
    if (g.key === 'MELEE_PROC') continue
    const n = Math.abs(Math.round(g.ramp === undefined ? g.amount : rampAt(g.ramp, level)))
    const id = `${g.key}|${g.percent ? '%' : 'n'}`
    out.set(id, { label: spellStatLabel(g.key), n: (out.get(id)?.n ?? 0) + n, unit: g.percent ? '%' : '' })
  }
  return out
}

/** "STA 40 to 50", "adds AC 22", "no ATK": every stat the two differ on, what the newer one adds first. */
function statWords(older: UnlockSpell, newer: UnlockSpell, level: number): string[] {
  const was = amounts(older, level)
  const now = amounts(newer, level)
  const changed: string[] = []
  const added: string[] = []
  for (const [id, a] of now) {
    const b = was.get(id)
    if (b === undefined) added.push(`adds ${a.label} ${String(a.n)}${a.unit}`)
    else if (b.n !== a.n) changed.push(`${a.label} ${String(b.n)} to ${String(a.n)}${a.unit}`)
  }
  const lost = [...was].filter(([id]) => !now.has(id)).map(([, b]) => `no ${b.label}`)
  return [...changed, ...added, ...lost]
}

/** Seconds or minutes to one decimal, a trailing .0 dropped. */
const tenth = (n: number): string => String(Math.round(n * 10) / 10)

/** "casts in 3 s, not 5" and "lasts 20.5 min, not 11", where the newer one is better at it. */
function timeWords(older: UnlockSpell, newer: UnlockSpell): string[] {
  const out: string[] = []
  if (older.castTimeMs !== undefined && newer.castTimeMs !== undefined && older.castTimeMs - newer.castTimeMs >= CAST_GAIN_MS) {
    out.push(`casts in ${tenth(newer.castTimeMs / 1000)} s, not ${tenth(older.castTimeMs / 1000)}`)
  }
  if (older.durationMs !== undefined && newer.durationMs !== undefined && older.durationMs > 0 && newer.durationMs >= older.durationMs * LASTS_GAIN) {
    out.push(`lasts ${tenth(newer.durationMs / 60_000)} min, not ${tenth(older.durationMs / 60_000)}`)
  }
  return out
}

/** What changing `older` for `newer` does, cast at `level`: "STR 67 to 76; casts in 3 s, not 5"; "newer spell" when nothing stated differs. */
export function swapGainWords(older: UnlockSpell | undefined, newer: UnlockSpell | undefined, level: number): string {
  if (older === undefined || newer === undefined || !kept(older) || !kept(newer)) return NEWER_SPELL
  const stats = statWords(older, newer, level)
  const said = stats.length > STATS_SAID ? [...stats.slice(0, STATS_SAID), `${String(stats.length - STATS_SAID)} more`] : stats
  const words = [...said, ...timeWords(older, newer)]
  return words.length === 0 ? NEWER_SPELL : words.join('; ')
}

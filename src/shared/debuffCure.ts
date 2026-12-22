// shared/debuffCure.ts — THE DEBUFF-ON-YOU ALERT (queue item 7, U2 of the 2026-12-22 user-asks scan; owner:
// "Queue it all and do it all"): a detrimental spell landed on you; name it, its cure, and who in your group can
// cast that cure.
//
// The engine's `debuffed` module keeps the landings (`debuffed.rs`): a `buffApply` on you whose every candidate the
// spell file calls detrimental and gives a duration, with the cure counters they all hang on you (poison, disease,
// curse) and what any of them does besides (slow, root, snare). This file decides which of them the player wants
// told (a kind list and a shortest duration, both adjustable on the Buffs tab), and writes the words.
//
// WHO CAN CURE is the spell file's cure spells (CURE_CLASSES, tests/debuffCure.test.mts derives it again from
// spells.json and must agree) against your own classes and level and your group's: the Spell sets group you set,
// and the roster's `/who` rows. A member whose level the log never stated counts as able. No counter: no cure spell
// removes it; the banner says so rather than guess at a dispel.
//
// It fires the Alerts tab's seeded "Debuffed" alert (src/main/alertDebuffedSeed.ts) once per landing, by `seq`.
//
// Pure; tests/debuffCure.test.mts.

import type { ClassAbbr } from './classCombo'

export const DEBUFFED_MODULE = 'debuffed'

export type CureCounter = 'poison' | 'disease' | 'curse'
export type DebuffEffect = 'slow' | 'root' | 'snare'

/** One landing, as `debuffed.rs Landing` serializes it. */
export interface DebuffLanding {
  seq: number
  ts: number
  /** The sentence the game printed. */
  message: string
  /** The spell, when the sentence is one spell's. */
  spell?: string
  /** Every spell the sentence could be, when more than one. */
  candidates?: string[]
  durationMs: number
  cures?: CureCounter[]
  /** Some candidate states a counter another does not. */
  cureUnsure?: boolean
  effects?: DebuffEffect[]
}

export interface DebuffedSnap {
  landings: DebuffLanding[]
}

/** A snapshot this file can read, or null. */
export function asDebuffedSnap(state: unknown): DebuffedSnap | null {
  const s = state as Partial<DebuffedSnap> | null
  return s !== null && typeof s === 'object' && Array.isArray(s.landings) ? (s as DebuffedSnap) : null
}

/**
 * The classes with a spell that strips each counter, and the lowest level they get one at: every spells.json row
 * with a `Decrease <X> Counter by` or `Cure <X>:` effect, pet-only spells and NPC-only spells left out.
 */
export const CURE_CLASSES: Record<CureCounter, Partial<Record<ClassAbbr, number>>> = {
  poison: { BRD: 45, BST: 13, CLR: 1, DRU: 5, PAL: 5, RNG: 13, SHM: 2 },
  disease: { BRD: 45, BST: 4, CLR: 4, DRU: 4, NEC: 13, PAL: 11, RNG: 22, SHD: 19, SHM: 1 },
  curse: { BRD: 52, CLR: 8, DRU: 8, PAL: 19, SHM: 9 }
}

/** What the cure is called in game. */
export const CURE_NAME: Record<CureCounter, string> = {
  poison: 'Cure Poison',
  disease: 'Cure Disease',
  curse: 'Remove Curse'
}

/** The kinds a player picks from; `other` is a debuff that is none of the rest (a stat or resist debuff). */
export type DebuffKind = CureCounter | DebuffEffect | 'other'
export const DEBUFF_KINDS: readonly DebuffKind[] = ['poison', 'disease', 'curse', 'slow', 'root', 'snare', 'other']
export const DEBUFF_KIND_LABEL: Record<DebuffKind, string> = {
  poison: 'Poison',
  disease: 'Disease',
  curse: 'Curse',
  slow: 'Slow',
  root: 'Root',
  snare: 'Snare',
  other: 'Other'
}

/** The player's choices: which kinds, and the shortest duration worth a banner. */
export interface DebuffAlertPrefs {
  kinds: DebuffKind[]
  minSec: number
}

/** Off by default: `other` (a stat or resist debuff) and anything under 18 s (three ticks: a stun, a short DoT). */
export const DEBUFF_ALERT_DEFAULTS: DebuffAlertPrefs = { kinds: ['poison', 'disease', 'curse', 'slow', 'root', 'snare'], minSec: 18 }
export const DEBUFF_MIN_SEC_MAX = 600

/** localStorage key of the player's choices (JSON). */
export const DEBUFF_ALERT_PREFS_KEY = 'eq.buffs.debuffAlert'

/** The stored choices, each held to what it may be; the defaults for anything unset or unreadable. */
export function debuffAlertPrefsOf(raw: string | null): DebuffAlertPrefs {
  let v: Partial<DebuffAlertPrefs> = {}
  try {
    v = raw === null ? {} : (JSON.parse(raw) as Partial<DebuffAlertPrefs>)
  } catch {
    v = {}
  }
  const kinds = Array.isArray(v.kinds) ? DEBUFF_KINDS.filter((k) => v.kinds?.includes(k)) : DEBUFF_ALERT_DEFAULTS.kinds
  const n = typeof v.minSec === 'number' && Number.isFinite(v.minSec) ? Math.round(v.minSec) : DEBUFF_ALERT_DEFAULTS.minSec
  return { kinds, minSec: Math.min(DEBUFF_MIN_SEC_MAX, Math.max(0, n)) }
}

/** The kinds a landing is: its cures and its effects, or `other` when it states neither. */
export function debuffKindsOf(l: DebuffLanding): DebuffKind[] {
  const kinds: DebuffKind[] = [...(l.cures ?? []), ...(l.effects ?? [])]
  return kinds.length > 0 ? kinds : ['other']
}

/** Does the player want this landing told? Any of its kinds picked, and it lasts at least the shortest. */
export function debuffWanted(l: DebuffLanding, prefs: DebuffAlertPrefs): boolean {
  return l.durationMs >= prefs.minSec * 1000 && debuffKindsOf(l).some((k) => prefs.kinds.includes(k))
}

/** A player who might cast a cure: you, or a group member. `level` absent when the log never stated it. */
export interface CureCaster {
  /** `you` for yourself. */
  name: string
  classes: readonly string[]
  level?: number
}

/** Who among `casters` can cast every cure the landing needs, in their order. */
export function curersOf(cures: readonly CureCounter[], casters: readonly CureCaster[]): string[] {
  if (cures.length === 0) return []
  const can = (c: CureCaster, cure: CureCounter): boolean =>
    c.classes.some((cls) => {
      const at = CURE_CLASSES[cure][cls as ClassAbbr]
      return at !== undefined && (c.level === undefined || c.level >= at)
    })
  return casters.filter((c) => cures.every((cure) => can(c, cure))).map((c) => c.name)
}

/** The tokens the seeded alert's banner fills: `{spell}`, `{cure}`. */
export function debuffCaptures(l: DebuffLanding, casters: readonly CureCaster[]): { spell: string; cure: string } {
  const spell = l.spell ?? l.message.replace(/\.$/, '')
  const cures = l.cures ?? []
  if (l.cureUnsure === true) return { spell, cure: 'cure not known' }
  if (cures.length === 0) return { spell, cure: 'no cure spell' }
  const who = curersOf(cures, casters)
  const names = cures.map((c) => CURE_NAME[c]).join(' + ')
  if (who.length > 0) return { spell, cure: `${names} (${who.join(', ')})` }
  // Nobody's classes known (yours not read yet, no group set): the classes that can, not a claim about the group.
  const known = casters.some((c) => c.classes.length > 0)
  return { spell, cure: `${names} (${known ? 'no one in your group' : cureClassesText(cures)})` }
}

/** The classes with every cure, lowest level first: `SHM CLR DRU +4`. */
function cureClassesText(cures: readonly CureCounter[]): string {
  const at = (cls: ClassAbbr): number => Math.max(...cures.map((c) => CURE_CLASSES[c][cls] ?? Infinity))
  const classes = (Object.keys(CURE_CLASSES[cures[0]]) as ClassAbbr[]).filter((cls) => Number.isFinite(at(cls))).sort((a, b) => at(a) - at(b) || a.localeCompare(b))
  const shown = classes.slice(0, 3).join(' ')
  return classes.length > 3 ? `${shown} +${String(classes.length - 3)}` : shown
}

/** The seeded alert's banner and speech; the tokens are APP_SIGNAL_CAPTURES.debuffed. */
export const DEBUFFED_ALERT_BANNER = '{spell}: {cure}'
export const DEBUFFED_ALERT_SPEECH = 'Debuffed'

/** How old a landing may be and still be news: the snapshot reaches the window a beat after the line. */
export const DEBUFF_FRESH_MS = 10_000

/** A landing's once-key. The log's time with its line, so a log read again from the top is not news twice. */
export function debuffKey(l: DebuffLanding): string {
  return `${String(l.ts)}:${String(l.seq)}`
}

/** The landings to tell now: not told yet, fresh (a log read from the top tells nothing), and wanted. */
export function debuffsDue(snap: DebuffedSnap | null, told: ReadonlySet<string>, now: number, prefs: DebuffAlertPrefs): DebuffLanding[] {
  if (snap === null) return []
  return snap.landings.filter((l) => !told.has(debuffKey(l)) && now - l.ts <= DEBUFF_FRESH_MS && debuffWanted(l, prefs))
}

/** A group member as the Spell sets group or the roster's `/who` row holds them. */
export interface GroupMemberClasses {
  name: string
  classes?: readonly string[]
  level?: number
}

/**
 * You first (as `you`), then each group member with classes: the Spell sets group you set, then the roster's `/who`
 * rows for anyone it does not name. One entry per name; the roster's level fills a set member's when it names them.
 */
export function cureCastersOf(
  you: { classes: readonly string[]; level?: number },
  party: readonly GroupMemberClasses[],
  roster: readonly GroupMemberClasses[]
): CureCaster[] {
  const out: CureCaster[] = [{ name: 'you', classes: you.classes, ...(you.level === undefined ? {} : { level: you.level }) }]
  const levelOf = (name: string): number | undefined => roster.find((r) => r.name.toLowerCase() === name.toLowerCase())?.level
  const seen = new Set<string>()
  for (const m of [...party, ...roster]) {
    const key = m.name.toLowerCase()
    if (seen.has(key) || m.classes === undefined || m.classes.length === 0) continue
    seen.add(key)
    const level = m.level ?? levelOf(m.name)
    out.push({ name: m.name, classes: m.classes, ...(level === undefined ? {} : { level }) })
  }
  return out
}

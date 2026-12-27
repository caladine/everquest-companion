// cleanup/beaten.ts — IS A PIECE OF GEAR WORSE THAN WHAT IS KEPT, IN EVERY NUMBER (fork #59)? Not a score: a score hides
// the one resist a fight needs. One item beats another when it goes everywhere the other goes, the same class can wear it,
// and no number of the other is higher, both as they are and both at +0. Only an attribute no class or board of the
// player ranks may be lower (INT on a warrior's helm). A ring, an earring or a one-hand weapon needs two that beat it. Pure.

import type { ClassAbbr } from '../classCombo'
import { usableBy } from '../planner/bisSheet'
import { GEAR_STAT_KEYS, type GearRow, type GearStatKey } from '../planner/gear'
import { activeChips, laneOf, type TierSetup } from '../planner/tierChips'
import { CLASS_TIERS } from '../planner/tierDefaults'
import { MANA_STAT } from '../planner/tierWeights'
import { weaponTypeOf } from '../planner/weaponType'
import type { Copy } from './copies'

/** The only numbers that may be ignored, when nothing ranks them. */
const ATTRIBUTES: readonly GearStatKey[] = ['STR', 'AGI', 'DEX', 'WIS', 'INT', 'CHA', 'MP', 'END']
const RESISTS: ReadonlySet<GearStatKey> = new Set(['SV_FIRE', 'SV_COLD', 'SV_MAGIC', 'SV_DISEASE', 'SV_POISON'])
/** A weapon's own three are compared as a ratio; weight and SV ALL (in each resist) not at all. */
const APART: ReadonlySet<GearStatKey> = new Set(['DMG', 'DELAY', 'WEIGHT', 'SV_ALL'])

/** The attributes these classes or boards rank. */
export function rankedAttributes(classes: readonly ClassAbbr[], setups: readonly TierSetup[]): Set<GearStatKey> {
  const out = new Set<GearStatKey>()
  const mana = (c: ClassAbbr): void => {
    out.add('MP')
    const stat = MANA_STAT[c]
    if (stat !== undefined) out.add(stat)
  }
  for (const c of classes) {
    for (const k of Object.keys(CLASS_TIERS[c])) if (k !== 'MANA') out.add(k as GearStatKey)
    if (CLASS_TIERS[c].MANA !== undefined) mana(c)
  }
  for (const s of setups) {
    for (const chip of activeChips(s.split)) {
      if (laneOf(s.board, chip) === 'Off') continue
      if (chip !== 'MANA_INT' && chip !== 'MANA_WIS') out.add(chip as GearStatKey)
    }
  }
  return out
}

const COMPARED: readonly GearStatKey[] = GEAR_STAT_KEYS.filter((k) => !APART.has(k))
const NUMBERS = new WeakMap<GearRow, Float64Array>()

/** A row's compared numbers, in `COMPARED`'s order: every held item is asked against every other, so they are read once. */
function numbersOf(r: GearRow): Float64Array {
  const had = NUMBERS.get(r)
  if (had !== undefined) return had
  const all = r.stats.SV_ALL ?? 0
  const out = Float64Array.from(COMPARED, (k) => (r.stats[k] ?? 0) + (RESISTS.has(k) ? all : 0))
  NUMBERS.set(r, out)
  return out
}

/** A weapon is only beaten by one of its own skill: the player may be raising that skill. */
const sameSkill = (a: string | undefined, b: string | undefined): boolean => weaponTypeOf(a) === weaponTypeOf(b) && (weaponTypeOf(a) !== null || a === b)

function weaponHolds(y: GearRow, x: GearRow): boolean {
  if (x.stats.DMG === undefined || x.stats.DELAY === undefined) return true
  if (y.stats.DMG === undefined || y.stats.DELAY === undefined) return false
  if (!sameSkill(y.skill, x.skill)) return false
  return y.stats.DMG >= x.stats.DMG && y.stats.DMG / y.stats.DELAY >= x.stats.DMG / x.stats.DELAY
}

/** No number of `x` is higher than `y`'s. */
function numbersHold(y: GearRow, x: GearRow, ranked: ReadonlySet<GearStatKey>): boolean {
  const more = numbersOf(y)
  const less = numbersOf(x)
  for (let i = 0; i < less.length; i++) {
    if (more[i] >= less[i]) continue
    if (!ATTRIBUTES.includes(COMPARED[i]) || ranked.has(COMPARED[i])) return false
  }
  return weaponHolds(y, x) && (y.elementalDmg ?? 0) >= (x.elementalDmg ?? 0) && (x.shield !== true || y.shield === true)
}

/** How many of it can be worn at once. */
function placesFor(row: GearRow): number {
  if (row.slots.some((s) => s === 'EAR' || s === 'WRIST' || s === 'FINGER')) return 2
  return row.slots.includes('PRIMARY') && row.slots.includes('SECONDARY') ? 2 : 1
}

export interface Beaten {
  /** 'yes': enough that beat it for good; 'now': only as levelled; 'no': nothing does; 'other': no class of the player wears it */
  v: 'yes' | 'now' | 'no' | 'other'
  by: readonly Copy[]
}

export interface BeatenAsk {
  stand: readonly Copy[]
  /** ids on their way out: they beat nothing */
  leaving: ReadonlySet<string>
  classes: readonly ClassAbbr[]
  deity: string | null
  ranked: ReadonlySet<GearStatKey>
}

/** The better of two equals is the one worn, then the higher, then the name's order, so equals never throw each other out. */
function first(a: Copy, b: Copy): number {
  return Number(b.worn) - Number(a.worn) || b.plus - a.plus || a.key.localeCompare(b.key)
}

function beats(y: Copy, x: Copy, ranked: ReadonlySet<GearStatKey>): 'yes' | 'now' | 'no' {
  if (y.row === undefined || x.row === undefined || y.even === undefined || x.even === undefined) return 'no'
  if (!numbersHold(y.row, x.row, ranked)) return 'no'
  if (x.held !== undefined && numbersHold(x.row, y.row, ranked) && first(x, y) <= 0) return 'no'
  return numbersHold(y.even, x.even, ranked) ? 'yes' : 'now'
}

/** Enough of them: a second copy of one item counts only when both are worn (a spare is merge fodder). */
function enough(list: readonly Copy[], need: number): boolean {
  const byKey = new Map<string, number>()
  for (const c of list) byKey.set(c.key, (byKey.get(c.key) ?? 0) + (c.worn ? c.count : 0))
  let n = 0
  for (const worn of byKey.values()) n += Math.max(1, worn)
  return n >= need
}

const wears = (row: GearRow, c: ClassAbbr, deity: string | null): boolean => usableBy(row, [c], deity)

const BY_SLOTS = new WeakMap<readonly Copy[], Map<string, readonly Copy[]>>()

/** What stands in everywhere these slots are, worked out once for each set of slots. */
function standingIn(stand: readonly Copy[], slots: GearRow['slots']): readonly Copy[] {
  const lists = BY_SLOTS.get(stand) ?? new Map<string, readonly Copy[]>()
  BY_SLOTS.set(stand, lists)
  const key = slots.join(' ')
  const had = lists.get(key) ?? stand.filter((y) => y.row !== undefined && slots.every((s) => y.row?.slots.includes(s)))
  lists.set(key, had)
  return had
}

/** Is `x` beaten, for every class of the player that can wear it? */
export function beatenBy(x: Copy, ask: BeatenAsk): Beaten {
  const row = x.row
  if (row === undefined) return { v: 'no', by: [] }
  const mine = ask.classes.filter((c) => wears(row, c, ask.deity))
  if (mine.length === 0) return { v: 'other', by: [] }
  const need = placesFor(row)
  const over: Copy[] = []
  const now: Copy[] = []
  for (const y of standingIn(ask.stand, row.slots)) {
    if (y.id === x.id || y.key === x.key || ask.leaving.has(y.id)) continue
    const v = beats(y, x, ask.ranked)
    if (v === 'no') continue
    now.push(y)
    if (v === 'yes') over.push(y)
  }
  const holds = (list: readonly Copy[]): boolean => mine.every((c) => enough(list.filter((y) => y.row !== undefined && wears(y.row, c, ask.deity)), need))
  if (holds(over)) return { v: 'yes', by: over.sort(first).slice(0, need) }
  return holds(now) ? { v: 'now', by: now.sort(first).slice(0, need) } : { v: 'no', by: [] }
}

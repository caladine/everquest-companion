// cleanup/judge.ts — ONE ITEM'S ANSWER (fork #59; requirements/inventory.md "Cleanup"). Every question is asked first
// (`Findings`, which the proof shows as they are), then the first rule of an ordered list that speaks decides. Safe is
// what is left when no rule spoke, and four last guards can still take it back. A FALSE "SAFE" IS THE WORST FAILURE:
// what the app does not know is a Check first, never a Safe. Pure.

import type { ClassAbbr } from '../classCombo'
import { isPotentialItem } from '../currencyLedger'
import { noteSaysSomething, type ItemRowFacts } from '../itemUse'
import { ERA_LABEL } from '../planner/era'
import { skillModText } from '../planner/skillMod'
import { scrollSpellName } from '../scrollSpell'
import { beatenBy, type Beaten } from './beaten'
import type { Copy } from './copies'
import { coveredBy, effectsOf, familyWords, type FxHolder, type ItemFx } from './effects'
import { nameAt, purposesOf, type Purpose, type PurposeAsk } from './purpose'
import { groupOf, type Verdict } from './reasons'
import type { CleanupRules, CleanupSpell } from './types'

export interface Findings {
  copy: Copy
  facts: ItemRowFacts | undefined
  /** the player's own word for keeping it: their Keep, a lock, a loadout, a plan, the wish list */
  held?: Verdict
  /** one of the standing "always keep" settings */
  rule?: Verdict
  /** a Best in slot sheet over what is held uses it */
  sheet?: Verdict
  gear: Beaten
  purposes: readonly Purpose[]
  /** the effects nothing else gives, and the words for those something does */
  lostFx: readonly ItemFx[]
  hadFx: readonly string[]
  /** a skill bonus the better items do not have */
  lostMod?: string
  /** something about its page the app cannot settle */
  doubt?: Verdict
  spell?: CleanupSpell
}

export interface Judge extends PurposeAsk {
  holders: readonly FxHolder[]
}

const IDLE_NOTE = /pp with|value to vendor|sold for|stacks up to|vendors? (?:for|at)|^\W*[\d.]+ ?pp|^costs about|^part of the [^.]* sets?\.?$/i

/** The page's note, when it says something about the item: not a price, not the armor set it is of, not its name again. */
export function realNote(f: ItemRowFacts, base: string): string | undefined {
  const { note } = f
  return note !== undefined && noteSaysSomething(note) && !IDLE_NOTE.test(note) && note.trim().toLowerCase() !== base.toLowerCase() ? note : undefined
}

function heldWord(copy: Copy, j: Judge, item: string): Verdict | undefined {
  const { world } = j
  if (world.kept(copy.base)) return { code: 'kept' }
  if (copy.worn) return { code: 'worn' }
  if (world.locked(copy.base)) return { code: 'locked' }
  const loadout = copy.held?.loadouts?.[0]
  if (loadout !== undefined) return { code: 'loadout', x: loadout.label }
  if (world.wished(item)) return { code: 'wished' }
  return world.planned(item) ? { code: 'planned' } : undefined
}

/** The standing "always keep" settings, off the item's facts and effects. */
export function ruleWord(f: ItemRowFacts | undefined, fx: readonly ItemFx[], j: Judge): Verdict | undefined {
  const { rules } = j.world
  const kept = fx.find((e) => rules.effects.has(e.family))
  if (kept !== undefined) return { code: 'effectKept', x: familyWords(kept.name) }
  const era = f?.eras.find((e) => rules.eras.has(e))
  if (era !== undefined) return { code: 'eraKept', x: ERA_LABEL[era] }
  if (rules.raid && f?.cleanup?.raid !== undefined) return { code: 'raidKept' }
  const zone = f?.cleanup?.zones.find((z) => rules.zones.has(z.toLowerCase()))
  return zone === undefined ? undefined : { code: 'zoneKept', x: zone }
}

function doubtOf(f: ItemRowFacts, copy: Copy): Verdict | undefined {
  const c = f.cleanup
  if (c === undefined) return { code: 'unknown' }
  if (c.temporary === true) return { code: 'temporary' }
  if (c.questFlag === true && f.quests.length + f.skyQuests.length === 0) return { code: 'questFlag' }
  if (realNote(f, copy.base) !== undefined) return { code: 'note' }
  if (c.unfinished === true || c.oddPage === true) return { code: 'unfinished' }
  if (c.food === true) return { code: 'food' }
  return c.like !== undefined && copy.row === undefined ? { code: 'alike', x: c.like } : undefined
}

const modKey = (skill: string): string => skill.trim().toLowerCase()

/** The first skill bonus none of the better items matches. */
function modLost(copy: Copy, by: readonly Copy[]): string | undefined {
  const lost = copy.row?.skillMods?.find((m) => !by.every((y) => y.row?.skillMods?.some((o) => modKey(o.skill) === modKey(m.skill) && o.percent >= m.percent) === true))
  return lost === undefined ? undefined : skillModText(lost)
}

/** Every question, asked. */
export function look(copy: Copy, j: Judge): Findings {
  const { world } = j
  const item = copy.held?.item ?? copy.base
  const facts = world.factsOf(item)
  const fx = effectsOf(copy.row)
  const had = fx.map((e) => ({ e, by: coveredBy(e, j.holders, copy.id) }))
  const gear: Beaten = copy.row === undefined ? { v: 'no', by: [] } : beatenBy(copy, j.beaten)
  const scroll = scrollSpellName(copy.base)
  const found: Findings = {
    copy,
    facts,
    held: heldWord(copy, j, item),
    rule: ruleWord(facts, fx, j),
    sheet: world.sheetUse.get(copy.id),
    gear,
    purposes: facts === undefined ? [] : purposesOf(copy.base, facts, j),
    lostFx: had.filter((h) => h.by === undefined).map((h) => h.e),
    hadFx: had.flatMap((h) => (h.by === undefined ? [] : [h.by.fx.name === h.e.name ? `${h.e.name}: you have it on ${h.by.name}` : `${h.e.name}: outranked by ${h.by.fx.name} on ${h.by.name}`])),
    lostMod: modLost(copy, gear.by),
    doubt: facts === undefined ? undefined : doubtOf(facts, copy),
    ...(scroll === undefined ? {} : { spell: world.spell(scroll) ?? { classes: null, known: null } })
  }
  return found
}

type Rule = (f: Findings, j: Judge) => Verdict | undefined

const first = (list: readonly Purpose[], v: Purpose['v']): Purpose | undefined => list.find((p) => p.v === v)
const classWords = (classes: readonly ClassAbbr[]): string => (classes.length > 3 ? `${classes.slice(0, 3).join(' ')} and more` : classes.join(' '))

/** What keeps any item, and what nobody should guess about: asked of gear and of everything else alike, in this order. */
const ANY_FIRST: readonly Rule[] = [
  (f) => f.held,
  (f) => (f.facts?.page === true ? undefined : { code: 'unknown' }),
  (f) => f.purposes.find((p) => p.verdict.code === 'epic')?.verdict,
  (f) => f.sheet,
  (f) => first(f.purposes, 'keep')?.verdict,
  (f) => f.rule
]

const RAID: Rule = (f) => (f.facts?.cleanup?.raid === undefined ? undefined : { code: 'raid' })
const ASK: Rule = (f) => first(f.purposes, 'ask')?.verdict
const DOUBT: Rule = (f) => f.doubt

/** Held for what it does, not for its numbers: a fishing pole, an instrument, or a hand item with no numbers at all. */
function isTool(copy: Copy): boolean {
  const { row } = copy
  if (row?.slots.some((s) => s === 'PRIMARY' || s === 'SECONDARY' || s === 'RANGE') !== true) return false
  if (/fishing pole|lock ?picks?/i.test(row.name) || /instrument|brass|percussion|string|wind/i.test(row.skill ?? '')) return true
  return Object.keys(row.stats).every((k) => k === 'WEIGHT')
}

/** Why gear's first quest or recipe no longer matters (asked after `ASK`, so all are settled): no row gives the gear's
 *  reason alone. */
const settledUse = (f: Findings): Pick<Verdict, 'also'> => (f.purposes.length === 0 ? {} : { also: f.purposes[0].verdict.code })

const GEAR_RULES: readonly Rule[] = [
  ...ANY_FIRST,
  RAID,
  (f) => (f.copy.row?.source === 'EPIC' ? { code: 'epic', x: classWords(f.copy.row.classes) } : undefined),
  (f) => (f.copy.row?.slots.includes('AMMO') === true ? { code: 'ammo' } : undefined),
  (f) => (isTool(f.copy) ? { code: 'tool' } : undefined),
  (f, j) => (j.world.excluded(f.copy.base) ? { code: 'excluded' } : undefined),
  (_f, j) => (j.world.classes.length === 0 ? { code: 'noClasses' } : undefined),
  (f) => (f.gear.v === 'other' ? { code: 'gearClass', x: classWords(f.copy.row?.classes ?? []) || 'another class' } : undefined),
  ASK,
  (f) => (f.gear.v === 'no' ? { code: f.copy.held === undefined ? 'closeNew' : 'close', ...settledUse(f) } : undefined),
  (f) => (f.gear.v === 'now' ? { code: 'levelOnly', ...settledUse(f) } : undefined),
  (f) => {
    const stuck = f.lostFx.find((e) => e.saveAt === undefined)
    return stuck === undefined ? undefined : { code: 'effectLost', x: stuck.name, ...settledUse(f) }
  },
  (f) => (f.lostMod === undefined ? undefined : { code: 'modLost', x: f.lostMod, ...settledUse(f) }),
  DOUBT,
  (f) => (f.lostFx.length === 0 ? undefined : { code: 'save', x: f.lostFx[0].name, n: f.lostFx[0].saveAt ?? 0 })
]

/** A scroll: known, wanted, or for a class the app cannot settle. */
const SCROLL: Rule = (f, j) => {
  const { spell } = f
  if (spell === undefined) return undefined
  if (spell.known === true) return RAID(f, j) ?? { code: 'spellKnown' }
  const { classes } = spell
  if (classes === null || j.world.classes.length === 0) return { code: 'spellUnsure' }
  if (!classes.some((c) => j.classes.includes(c))) return { code: 'spellClass', x: classWords(classes) }
  return spell.known === null ? { code: 'spellUnsure' } : { code: 'spellNew' }
}

const ITEM_RULES: readonly Rule[] = [
  (f) => f.held,
  (f) => (isPotentialItem(f.copy.base) ? { code: 'upgradeItem' } : undefined),
  ...ANY_FIRST,
  (f) => (f.facts?.other === 'Bag' ? { code: 'bag' } : undefined),
  RAID,
  ASK,
  SCROLL,
  (f) => (f.facts?.cleanup?.lone === undefined ? undefined : { code: 'lone', x: f.facts.cleanup.lone }),
  (f) => (f.facts?.other?.startsWith('Effect') !== true ? undefined : { code: f.purposes.length === 0 ? 'hasEffect' : 'effectToo' }),
  DOUBT,
  (f) => (f.purposes.length === 0 ? { code: 'none' } : undefined)
]

/** What a clean item is safe for: the better item, or why its quests and recipes no longer matter (at most two). */
function safeWord(f: Findings): Verdict {
  if (f.gear.by.length > 0) return { code: 'beaten', x: nameAt(f.gear.by[0]), ...settledUse(f) }
  const codes = [...new Set(f.purposes.map((p) => p.verdict.code))]
  return { code: codes[0], ...(codes[1] === undefined ? {} : { also: codes[1] }) }
}

/** What is not known of the item while a setting asks for it: its expansion, or its zone. */
export function unsettled(c: ItemRowFacts | undefined, rules: CleanupRules): Verdict | undefined {
  if (rules.eras.size > 0 && (c?.eras.length ?? 0) === 0) return { code: 'noEra' }
  return rules.zones.size > 0 && c?.cleanup?.zonesOpen === true ? { code: 'noZone' } : undefined
}

/** The last word on a would-be Safe: what is still not known about it. `plus` is the highest copy's. */
export function guarded(v: Verdict, f: Findings, j: Judge, plus: number): Verdict {
  if (groupOf(v) !== 'safe') return v
  const open = unsettled(f.facts, j.world.rules)
  if (open !== undefined) return open
  if (plus >= RAISED_FROM) return { code: 'raised', n: plus }
  if (v.code === 'spellKnown') return v
  if (!j.world.piecesKnown) return { code: 'piecesUnread' }
  return f.facts?.cleanup?.sourced === true ? v : { code: 'noSource' }
}

/** From this ` +N` on, work went into it (rule 4). */
export const RAISED_FROM = 4

export function decide(f: Findings, j: Judge, plus: number): Verdict {
  for (const rule of f.copy.row === undefined ? ITEM_RULES : GEAR_RULES) {
    const v = rule(f, j)
    if (v !== undefined) return guarded(v, f, j, plus)
  }
  return guarded(safeWord(f), f, j, plus)
}

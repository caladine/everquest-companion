// moteCalcText.ts — the mote calculator's words, one copy for the Motes section (features/loot/motes) and its overlay
// (overlay/MoteOverlay.tsx). Pure (tests/moteCalc.test.mts).

import { fmtCount } from './fmtCount'
import type { MixGoal, MixStep, MixUse } from './moteMix'
import { BEYOND_HALF, MOTE_GRADES, type CalcStep, type MoteFamily, type MoteStep, type MoteTarget, type StepHeld, type VoidMote, type VoidStep } from './moteCalc'
import type { VoidHeld } from './moteCalcState'

export const plural = (n: number, word: string): string => `${fmtCount(n)} ${word}${n === 1 ? '' : 's'}`

export const FAMILY_WORD: Readonly<Record<MoteFamily, string>> = { m: 'mote', f: 'fragment' }
export const MOTE_KINDS: readonly { kind: MoteTarget; label: string }[] = [
  { kind: 'item', label: 'Item' },
  { kind: 'spell', label: 'Spell' },
  { kind: 'disc', label: 'Discipline' }
]

export const VOID_STEP = 'Void-Touched Potential'
export const BEYOND_STEP = 'Void Fragment of the Beyond'
export const VOID_NAME: Readonly<Record<VoidMote, string>> = { touched: VOID_STEP, beyond: BEYOND_STEP }
/** Both kinds, for a step either does whole; the Fragment's short name, so a row's line does not wrap. */
export const OR_VOID = `or 1 ${VOID_STEP} or Void Fragment`

/** `You have 3 and 2`, the Potentials first; '' when no export says. */
export function voidHeldText(v: VoidHeld): string {
  if (v.touched === null && v.beyond === null) return ''
  return `You have ${fmtCount(v.touched ?? 0)} and ${fmtCount(v.beyond ?? 0)}`
}

/** `9 Superior motes`, `1 Plain fragment`. */
export const gradeCount = (n: number, fam: MoteFamily, grade: number): string => plural(n, `${MOTE_GRADES[grade]} ${FAMILY_WORD[fam]}`)

/** What a step takes, in a few words. */
export function stepTakes(r: CalcStep, fam: MoteFamily): string {
  if (r.kind === 'mote') return gradeCount(r.count, fam, r.grade)
  if (r.kind === 'copies') return 'Spare copies'
  return `1 ${r.kind === 'void' ? VOID_NAME[r.by] : BEYOND_STEP}`
}

/** `+8 → +9`; half the +10 bar, `+10 → half`. */
export const stepName = (r: { from: number; half?: true }): string => `+${String(r.from)} → ${r.half === true ? 'half' : `+${String(r.from + 1)}`}`

/** `2 Major, 1 Greater`. */
export const gradeList = (list: readonly { grade: number; n: number }[]): string => list.map((u) => `${fmtCount(u.n)} ${MOTE_GRADES[u.grade]}`).join(', ')

/** What fills the first half of the +10 bar. */
export function halfNote(kind: MoteTarget, by: VoidMote | null): string {
  const bar = `+11 needs the +10 bar at ${fmtCount(BEYOND_HALF)} / ${fmtCount(2 * BEYOND_HALF)} first. Motes stop at +10.`
  if (kind !== 'item') return `${bar} Assumed to work as on an item.`
  return by === 'beyond' ? `${bar} Assumed: a Fragment fills it as a ${VOID_STEP} does.` : bar
}

/** What crosses to +11. `x`: an item's points on its +10 bar, 0 when it is not there yet. */
export function beyondNote(x: number): string {
  return x >= BEYOND_HALF ? 'The +10 bar is half full, so it is ready.' : 'Nothing else crosses to +11.'
}

/** What a void step stands in for: `or 51 Infinite`; the half bar says what it is for. */
export function voidNote(kind: MoteTarget, r: VoidStep, instead: { grade: number; n: number }[]): string {
  if (r.half === true) return halfNote(kind, r.by)
  return instead.length === 0 ? '' : `or ${gradeList(instead)}`
}

interface Savings {
  motes: number
  points: number
  takes: { grade: number; n: number }[]
}
const savesWords = (s: Savings): string => `${s.motes === 1 ? 'The void mote saves' : `The ${String(s.motes)} void motes save`} ${plural(s.points, 'point')}`

/** `They save 768 points: 29 Ascendant, 51 Infinite.`; '' for none. */
export function savingsText(s: Savings): string {
  if (s.motes === 0) return ''
  return `${savesWords(s)}: ${gradeList(s.takes)}.`
}

/** `2 Void-Touched Potentials and 1 Void Fragment of the Beyond`; '' for none. */
export function voidCount(voids: number, beyonds: number): string {
  const frag = `${fmtCount(beyonds)} Void Fragment${beyonds === 1 ? '' : 's'} of the Beyond`
  return [...(voids > 0 ? [plural(voids, VOID_STEP)] : []), ...(beyonds > 0 ? [frag] : [])].join(' and ')
}

/** What the player's own motes do on a step, when it is more than handing over the ones shown: condensing first, other
 *  grades instead, and a need that differs because theirs leave more or less over. Empty when there is nothing to say. */
export function heldNotes(step: MoteStep, held: StepHeld): string[] {
  const out: string[] = []
  if (held.count !== step.count) {
    const why = held.count < step.count ? 'more is' : 'less is'
    out.push(held.count === 0 ? 'With yours it takes none: what is left over from the step before covers it.' : `With yours it takes ${fmtCount(held.count)}: ${why} left over from the step before.`)
  }
  if (held.condense.length > 0) out.push(`First condense ${held.condense.map((c) => `${fmtCount(c.n)} ${MOTE_GRADES[c.grade]} into ${fmtCount(c.made)} ${MOTE_GRADES[c.grade + 1]}`).join(', then ')}.`)
  if (held.use.some((u) => u.grade !== step.grade)) out.push(`Use ${gradeList(held.use)} of yours.`)
  return out
}

// ---- both families together (shared/moteMix.ts): every count says which it is ----------------------

/** `2 Major, 1 Greater motes`, `1 Major fragment`. */
export function familyList(list: readonly { grade: number; n: number }[], fam: MoteFamily): string {
  return `${gradeList(list)} ${FAMILY_WORD[fam]}${list.length === 1 && list[0].n === 1 ? '' : 's'}`
}

/** The player's own a step spends, a line each, in the order they go in: `3 Major motes first`, `then 1 Major fragment`. */
export function mixUses(use: readonly MixUse[]): string[] {
  const each = use.map((u) => gradeCount(u.n, u.fam, u.grade))
  return each.length < 2 ? each : each.map((t, i) => (i === 0 ? `${t} first` : `then ${t}`))
}

/** `5 Greater motes or 3 Greater fragments`: what to get for a step in either family alone. A family that needs none, since
 *  the ones got for the step before spill enough, says so. */
export function mixBuy(r: MixStep): string {
  const { m, f } = r.buy
  if (m.n === 0 && f.n === 0) return 'nothing more: what you get for the step before spills enough'
  if (m.n === 0 || f.n === 0) return `${m.n === 0 ? gradeCount(f.n, 'f', f.grade) : gradeCount(m.n, 'm', m.grade)}, or no more ${FAMILY_WORD[m.n === 0 ? 'm' : 'f']}s`
  return `${gradeCount(m.n, 'm', m.grade)} or ${gradeCount(f.n, 'f', f.grade)}`
}

/** A step the points spilled into it cover whole. */
export const MIX_NOTHING = 'Nothing: the spilled points cover it'

/** What a step done with both takes, in one line. */
export function mixTakes(r: MixStep): string {
  const own = mixUses(r.use).join(', ')
  if (r.short === 0) return own === '' ? MIX_NOTHING : own
  return own === '' ? mixBuy(r) : `${own}, short ${plural(r.short, 'point')}`
}

/** The same for any row of the plan. */
export const mixRowTakes = (r: MixStep | Exclude<CalcStep, MoteStep>): string => (r.kind === 'mix' ? mixTakes(r) : stepTakes(r, 'm'))

/** `short 14 points`. */
export const mixShort = (r: MixStep): string => `short ${plural(r.short, 'point')}`

/** What to get for a step that also takes the player's own: it goes in after them. '' when nothing is to get. A step the
 *  player's own cover can still take one, when what was got before it left no room for a piece of theirs. */
export const mixGet = (r: MixStep): string => (r.use.length === 0 || (r.short === 0 && r.buy.m.n + r.buy.f.n === 0) ? '' : `Then get ${mixBuy(r)}.`)

/** `Starts with 7 points spilled over from the step before.`; '' for none. */
export const mixCarried = (r: MixStep): string => (r.carried === 0 ? '' : `Starts with ${plural(r.carried, 'point')} spilled over from the step before.`)

/** `The last one spills 7 points over into +5.`; '' for none. */
export function mixSpill(r: MixStep): string {
  if (r.spill === 0) return ''
  const one = r.use.length === 1 && r.use[0].n === 1
  return `${one ? 'It spills' : 'The last one spills'} ${plural(r.spill, 'point')} over into +${String(r.from + 1)}.`
}

/** A void step in both families' motes: `or 51 Infinite motes or 12 Infinite fragments`. */
export function mixVoidNote(kind: MoteTarget, r: VoidStep, m: { grade: number; n: number }[], f: { grade: number; n: number }[]): string {
  if (r.half === true) return halfNote(kind, r.by)
  return m.length === 0 || f.length === 0 ? '' : `or ${familyList(m, 'm')} or ${familyList(f, 'f')}`
}

/** `The void mote saves 512 points: 51 Infinite motes or 12 Infinite fragments.`; '' for none. */
export function mixSavingsText(m: Savings, f: Savings): string {
  if (m.motes === 0) return ''
  return `${savesWords(m)}: ${familyList(m.takes, 'm')} or ${familyList(f.takes, 'f')}.`
}

/** The whole climb in the player's own: `you use 3 Major motes, 1 Major fragment`. */
export const mixSpentText = (spent: readonly MixUse[]): string => (spent.length === 0 ? 'none of yours' : `you use ${spent.map((u) => gradeCount(u.n, u.fam, u.grade)).join(', ')}`)

/** What is missing over the whole climb, in either family alone. */
export function mixShortText(short: number, m: { grade: number; n: number }[], f: { grade: number; n: number }[]): string {
  return `Still short ${plural(short, 'point')}: get ${familyList(m, 'm')} or ${familyList(f, 'f')}.`
}

/** `You hold enough. It ends at +5, 7 / 32.` `end` null: other steps follow, so where it ends is not said. */
export function mixEnoughText(end: { level: number; bar: number } | null, item = true): string {
  return end === null ? 'You hold enough.' : `You hold enough. ${mixEndText(end, item)}`
}

/** `It ends at +5, 7 / 32.`: the level reached and the points on its bar; a spell's +10 has no bar. */
export function mixEndText(end: { level: number; bar: number }, item = true): string {
  const bar = item || end.level < 10 ? `, ${fmtCount(end.bar)} / ${fmtCount(2 ** end.level)}` : ''
  return `It ends at +${String(end.level)}${bar}.`
}

/** The two goals of Both on an item (owner, 2026-12-26). */
export const MIX_GOALS: readonly { goal: MixGoal; label: string; title: string }[] = [
  { goal: 'min', label: 'Minimum', title: 'Reach the level with the fewest points left over' },
  { goal: 'spill', label: 'Max spillover', title: 'Reach the level and spill the most points into the next one. Grades that still work there are kept.' }
]

/** One line for the goal in force, under the steps. `goal` null: a spell or a discipline, which has the one. `short`: the
 *  player's own do not cover the climb, so Max spillover has nothing to spill. */
export function mixRule(goal: MixGoal | null, short = false): string {
  if (goal === 'spill') return short ? 'Max spillover: nothing spills until you hold enough, so this is the Minimum plan.' : 'Max spillover: the biggest goes in last, so the most points spill over.'
  return `${goal === null ? 'Both' : 'Minimum'}: the fewest points left over, small grades first.`
}
export const MIX_UNREAD = 'Read or type your counts to use motes and fragments together.'

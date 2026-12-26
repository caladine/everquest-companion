// moteCalcText.ts — the mote calculator's words, one copy for the Motes section (features/loot/motes) and its overlay
// (overlay/MoteOverlay.tsx). Pure (tests/moteCalc.test.mts).

import { fmtCount } from './fmtCount'
import type { MixStep, MixUse } from './moteMix'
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

/** `3 Major motes`, `1 Major fragment`: the player's own a step spends, a line each. */
export const mixUses = (use: readonly MixUse[]): string[] => use.map((u) => gradeCount(u.n, u.fam, u.grade))

/** `5 Greater motes or 3 Greater fragments`: what a step's missing points are in either family alone. */
export const mixBuy = (r: MixStep): string => `${gradeCount(r.buy.m.n, 'm', r.buy.m.grade)} or ${gradeCount(r.buy.f.n, 'f', r.buy.f.grade)}`

/** What a step done with both takes, in one line. */
export function mixTakes(r: MixStep): string {
  const own = mixUses(r.use).join(' + ')
  if (r.short === 0) return own === '' ? 'Nothing more' : own
  return own === '' ? mixBuy(r) : `${own}, short ${plural(r.short, 'point')}`
}

/** The same for any row of the plan. */
export const mixRowTakes = (r: MixStep | Exclude<CalcStep, MoteStep>): string => (r.kind === 'mix' ? mixTakes(r) : stepTakes(r, 'm'))

/** `short 14 points`. */
export const mixShort = (r: MixStep): string => `short ${plural(r.short, 'point')}`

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

/** The whole climb in the player's own: `of yours 3 Major motes, 1 Major fragment`. */
export const mixSpentText = (spent: readonly MixUse[]): string => (spent.length === 0 ? 'none of yours' : `of yours ${mixUses(spent).join(', ')}`)

/** What is missing over the whole climb, in either family alone. */
export function mixShortText(short: number, m: { grade: number; n: number }[], f: { grade: number; n: number }[]): string {
  return `Still short ${plural(short, 'point')}: ${familyList(m, 'm')} or ${familyList(f, 'f')}.`
}

/** `You hold enough.`, with what is left over. */
export const mixEnoughText = (over: number): string => (over === 0 ? 'You hold enough.' : `You hold enough, with ${plural(over, 'point')} left over.`)

export const MIX_RULE = 'Both spends your motes and fragments together: the fewest points missing, then the fewest left over, then the small grades first. It does not condense.'
export const MIX_UNREAD = 'Your counts are not read, so each step is shown both ways. Read or type them, and the steps spend both together.'

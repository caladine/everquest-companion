// gear/donorPick.ts — WHICH DONORS THE AMPLIFICATION'S DONOR BOX LISTS, AND IN WHAT ORDER (UpgradeSlider's DonorPick).
//
// Pure, so the specs pin it. Each donor is fitted to the host's classes and to yours (`donorClassFit`, owner 2026-12-22:
// "items you can't donate into are obvious in some way"): clean, narrows, or none (no class of yours, or none at all).
// A donor that shares no equip slot with the host is LEFT OUT, by the planner's own rule (`slotFits`, shared/planner/
// rules.ts; owner, 2026-12-22: "Exaltation rules in general should already exist and apply right?"): a Range-only bow
// cannot go into a Primary/Secondary sword, an item listing Primary Secondary Range fits either. A worn item whose
// inventory export names such a donor still reads it (the export is the game's word): the box only stops offering it.
//
// AN EMPTY BOX IS A SHORT LIST WORTH PICKING FROM (review 2026-12-22: the first 50 of an A-Z list were all clean junk, and
// the marked donors never showed until you typed). The item itself first, then the clean donors ranked by what an
// exaltation adds: DMG/delay for a weapon host or a toolbar over every item (the donor's DMG lands on the host's delay,
// itemUpgrade.ts "THE DONOR"), else HP, mana, endurance, AC and attributes. Then a few of the marked ones, ranked the
// same way, so the marking is seen. TYPING searches every name, in the same fit order, each group capped so a common
// word cannot push the marked ones out.

import { donorClassFit, type DonorClassFit } from '../../../../shared/itemUpgrade'
import { slotFits } from '../../../../shared/planner/rules'
import type { EquipSlot } from '../../../../shared/planner/types'

/** One item an Amplification's donor can be: its name, its classes (`[]` = the page stated none), its slots, and its rank keys. */
export interface DonorChoice {
  name: string
  classes: readonly string[]
  /** normalized equip slots (`GearRow.slots`) */
  slots: readonly EquipSlot[]
  /** base DMG / delay, a weapon only */
  ratio?: number
  /** base HP + mana + endurance + AC + attributes, the stated positives */
  bulk?: number
}

/** A fitted donor in the box: the fit decides its group, the rank its place in the empty box's list. */
export interface DonorFitted {
  choice: DonorChoice
  fit: DonorClassFit
}

/** Clean first, then those that narrow the host's classes, then those that leave none of yours (or none). */
const FIT_ORDER: Record<DonorClassFit['fit'], number> = { clean: 0, narrows: 1, none: 2 }

/** How many of each group the empty box shows, and the most a typed search shows. */
export const DONOR_DEFAULT_CAP: Readonly<Record<DonorClassFit['fit'], number>> = { clean: 25, narrows: 8, none: 8 }
export const DONOR_SEARCH_CAP: Readonly<Record<DonorClassFit['fit'], number>> = { clean: 40, narrows: 20, none: 20 }

/** What the empty box ranks by: DMG/delay (`ratio`) or the stated bulk. */
export type DonorRankBy = 'ratio' | 'bulk'

/** The rank key a weapon host (or a toolbar over every item) reads, and what anything else reads. */
export function donorRankBy(host: DonorChoice | undefined, toolbar: boolean): DonorRankBy {
  return toolbar || host?.ratio !== undefined ? 'ratio' : 'bulk'
}

/**
 * Every donor that shares an equip slot with the host (`slotFits`; `hostSlots` undefined: a toolbar over every item, `[]`:
 * the host's slot is unknown, which vetoes nothing), fitted to the host's classes (undefined: the toolbar) and to yours.
 */
export function fitDonors(donors: readonly DonorChoice[], host: readonly string[] | undefined, mine: readonly string[], hostSlots?: readonly EquipSlot[]): DonorFitted[] {
  const fits = (d: DonorChoice): boolean => hostSlots === undefined || slotFits(d.slots, hostSlots, null)
  return donors.filter(fits).map((choice) => ({ choice, fit: donorClassFit(host, choice.classes, mine) }))
}

/** The empty box: the host itself (when it keeps its own classes), then each group's best by `by` (none without the key), each capped. */
export function donorDefaultList(fitted: readonly DonorFitted[], hostName: string | undefined, by: DonorRankBy): DonorFitted[] {
  const key = (d: DonorFitted): number | undefined => (by === 'ratio' ? d.choice.ratio : d.choice.bulk)
  const self = hostName === undefined ? undefined : fitted.find((d) => d.fit.fit === 'clean' && d.choice.name.toLowerCase() === hostName.toLowerCase())
  const out: DonorFitted[] = self === undefined ? [] : [self]
  for (const fit of ['clean', 'narrows', 'none'] as const) {
    const ranked = fitted
      .filter((d) => d.fit.fit === fit && d !== self && (key(d) ?? 0) > 0)
      .sort((a, b) => (key(b) ?? 0) - (key(a) ?? 0) || a.choice.name.localeCompare(b.choice.name))
    out.push(...ranked.slice(0, DONOR_DEFAULT_CAP[fit] - (fit === 'clean' && self !== undefined ? 1 : 0)))
  }
  return out
}

/** A typed search: every name holding the text, in fit order then A-Z, each group capped. */
export function donorSearch(fitted: readonly DonorFitted[], text: string): DonorFitted[] {
  const q = text.trim().toLowerCase()
  const hits = fitted.filter((d) => d.choice.name.toLowerCase().includes(q))
  hits.sort((a, b) => FIT_ORDER[a.fit.fit] - FIT_ORDER[b.fit.fit] || a.choice.name.localeCompare(b.choice.name))
  const seen: Record<DonorClassFit['fit'], number> = { clean: 0, narrows: 0, none: 0 }
  return hits.filter((d) => ++seen[d.fit.fit] <= DONOR_SEARCH_CAP[d.fit.fit])
}

/**
 * An option's second line: what the donor does to the classes, in plain words (review 2026-12-22: "Its classes leave
 * NONE" read as code), the shorter of what it leaves and what it removes first, and its DMG/delay for a weapon. Empty for a clean donor that is no weapon.
 */
export function donorSecondLine(d: DonorFitted): string {
  const { fit } = d
  const gone = fit.removed.length > 0 ? `; removes ${fit.removed.join(' ')}` : ''
  const classes =
    fit.fit === 'clean'
      ? ''
      : fit.reason === 'no class left'
        ? 'No class could use it: the two items share no class'
        : fit.reason === 'no class of yours'
          ? `Only ${fit.left.join(' ')} could use it: none of your classes`
          : fit.removed.length > 0 && fit.removed.length < fit.left.length
            ? `Removes ${fit.removed.join(' ')}`
            : `Leaves ${fit.left.join(' ')}${gone}`
  const ratio = d.choice.ratio === undefined ? '' : `DMG/delay ${d.choice.ratio.toFixed(2)}`
  return [classes, ratio].filter((s) => s !== '').join(' · ')
}

/** A group's heading in the box. `fresh`: the empty box, whose clean group is the ranked suggestions. */
export function donorGroupLabel(fit: DonorClassFit['fit'], opts: { fresh: boolean; toolbar: boolean; by: DonorRankBy }): string {
  if (fit === 'narrows') return 'Narrows its classes'
  if (fit === 'none') return 'Leaves none of your classes'
  if (!opts.fresh) return opts.toolbar ? 'Your classes can use' : 'Keeps its classes'
  const best = opts.by === 'ratio' ? 'best DMG/delay' : 'most HP, mana, AC and attributes'
  return opts.toolbar ? `Suggested: ${best} your classes can use` : `Suggested: itself, then the ${best}`
}

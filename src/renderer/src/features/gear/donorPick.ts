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
//
// WHAT IT IS WORTH (owner, 2026-12-23, on the wiki's donor panel: "Build what you think"): on the item card each donor
// says what the item reads with it against its own exaltation ("27 DMG, +2 vs its own"), the list ranks by that number,
// `bestDamageDonor` is the button's pick and `donorChanges` the gains and losses under the box. All of it is
// `scaleGearVector`'s, the Gear table's own arithmetic. A donor not known to be in the game yet is never suggested or
// picked; typed, it is listed and says so. A donor whose race list rules the item out is left out (`racesClash`).

import { donorClassFit, type DonorClassFit, type ItemUpgradeState } from '../../../../shared/itemUpgrade'
import { GEAR_STAT_KEYS, type GearRow, type GearStatKey, type GearStats } from '../../../../shared/planner/gear'
import { scaleGearRow, scaleGearVector } from '../../../../shared/planner/gearScale'
import { racesClash, slotFits } from '../../../../shared/planner/rules'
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
  /** the gear row behind it: its numbers and races */
  row?: GearRow
  /** the era join says it is not in the game yet: said on its line when typed */
  notOut?: boolean
  /** the era join cannot say it is in the game: never suggested, never the button's pick (`eraUnconfirmed`) */
  unconfirmed?: boolean
}

/** What a weapon's DMG reads with a donor's exaltation, and that less what it reads with its own. */
export interface DonorDamage {
  dmg: number
  vsOwn: number
}

/** A fitted donor in the box: the fit decides its group, the rank its place in the empty box's list. */
export interface DonorFitted {
  choice: DonorChoice
  fit: DonorClassFit
  /** on the item card of a weapon, for a donor that is one too */
  damage?: DonorDamage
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

/** The state every comparison reads: a +11 with its Amplification slot filled. */
const AMPLIFIED: ItemUpgradeState = { full: 11, fraction: 0, amplified: true }

/** Only what a weapon's DMG depends on. */
const weaponOnly = (s: GearStats): GearStats => ({ ...(s.DMG === undefined ? {} : { DMG: s.DMG }), ...(s.DELAY === undefined ? {} : { DELAY: s.DELAY }) })

/** The damage reading for one host, its own exaltation worked out once; undefined for a host that is no weapon. */
function damageReader(host: GearRow | undefined): ((donor: GearRow | undefined) => DonorDamage | undefined) | undefined {
  if (host === undefined || !gearIsWeapon(host.stats)) return undefined
  const mine = weaponOnly(host.stats)
  const own = scaleGearVector(mine, { state: AMPLIFIED }).DMG ?? 0
  return (donor) => {
    if (donor === undefined || !gearIsWeapon(donor.stats)) return undefined
    const dmg = donor.key === host.key ? own : (scaleGearVector(mine, { state: AMPLIFIED, donor: { stats: weaponOnly(donor.stats) } }).DMG ?? 0)
    return { dmg, vsOwn: dmg - own }
  }
}

const gearIsWeapon = (s: GearStats): boolean => (s.DMG ?? 0) > 0 && (s.DELAY ?? 0) > 0

/** The item the donors are fitted to, on the item card: its slots and its gear row. */
export interface DonorHost {
  slots?: readonly EquipSlot[]
  row?: GearRow
}

/**
 * Every donor that shares an equip slot with the host (`slotFits`; `slots` undefined: a toolbar over every item, `[]`:
 * the host's slot is unknown, which vetoes nothing) and whose races do not rule it out, fitted to the host's classes
 * (undefined: the toolbar) and to yours. `row` is the item card's own row: each weapon then says its damage.
 */
export function fitDonors(donors: readonly DonorChoice[], host: readonly string[] | undefined, mine: readonly string[], on: DonorHost = {}): DonorFitted[] {
  const { slots: hostSlots, row: hostRow } = on
  const isHost = (d: DonorChoice): boolean => hostRow !== undefined && d.row?.key === hostRow.key
  const fits = (d: DonorChoice): boolean => isHost(d) || ((hostSlots === undefined || slotFits(d.slots, hostSlots, null)) && !racesClash(d.row?.races ?? [], hostRow?.races ?? []))
  const damageOf = damageReader(hostRow)
  return donors.filter(fits).map((choice) => {
    const damage = damageOf?.(choice.row)
    return { choice, fit: donorClassFit(host, choice.classes, mine), ...(damage === undefined ? {} : { damage }) }
  })
}

/** The better donor first: the item's DMG with it when known, the stats that break a tie, then the plain key, then A-Z. */
function byWorth(by: DonorRankBy): (a: DonorFitted, b: DonorFitted) => number {
  const key = (d: DonorFitted): number => (by === 'ratio' ? d.choice.ratio : d.choice.bulk) ?? 0
  return (a, b) => {
    if (a.damage !== undefined && b.damage !== undefined) {
      const better = b.damage.dmg - a.damage.dmg || (b.choice.bulk ?? 0) - (a.choice.bulk ?? 0)
      if (better !== 0) return better
    }
    return key(b) - key(a) || a.choice.name.localeCompare(b.choice.name)
  }
}

/** The donor that keeps every class of the item, is in the game, and reads the most DMG above the item's own; undefined when none beats its own. */
export function bestDamageDonor(fitted: readonly DonorFitted[]): DonorFitted | undefined {
  return fitted.filter((d) => d.fit.fit === 'clean' && d.choice.unconfirmed !== true && (d.damage?.vsOwn ?? 0) > 0).sort(byWorth('ratio')).at(0)
}

/** One stat the donor moves, against the item's own exaltation. */
export interface DonorChange {
  label: string
  delta: number
}

const ATTRIBUTES: readonly GearStatKey[] = ['STR', 'STA', 'AGI', 'DEX', 'WIS', 'INT', 'CHA']
const RESISTS: readonly GearStatKey[] = ['SV_FIRE', 'SV_COLD', 'SV_MAGIC', 'SV_DISEASE', 'SV_POISON']
const CHANGE_LABEL: Partial<Record<GearStatKey, string>> = { MP: 'Mana', END: 'Endurance', HASTE: 'Haste', BACKSTAB: 'Backstab' }
const changeLabel = (k: GearStatKey): string => CHANGE_LABEL[k] ?? k.replace('SV_VOID', 'SV Void').replace('SV_FIRE', 'SV Fire').replace('SV_COLD', 'SV Cold').replace('SV_MAGIC', 'SV Magic').replace('SV_DISEASE', 'SV Disease').replace('SV_POISON', 'SV Poison')

/**
 * What `donor`'s exaltation gives and takes on `host` against the host's own, DMG apart (`DonorDamage`): gains first.
 * All seven attributes, or all five resists, moving by the same number are said once.
 */
export function donorChanges(host: GearRow, donor: GearRow): DonorChange[] {
  const own = scaleGearRow(host, AMPLIFIED).stats
  const other = scaleGearRow(host, AMPLIFIED, donor).stats
  const delta = (k: GearStatKey): number => (other[k] ?? 0) - (own[k] ?? 0)
  const out: DonorChange[] = []
  const said = new Set<GearStatKey>(['DMG'])
  for (const [keys, label] of [[ATTRIBUTES, 'all attributes'], [RESISTS, 'all resists']] as const) {
    const first = delta(keys[0])
    if (first === 0 || !keys.every((k) => delta(k) === first)) continue
    out.push({ label, delta: first })
    keys.forEach((k) => said.add(k))
  }
  for (const k of GEAR_STAT_KEYS) if (!said.has(k) && delta(k) !== 0) out.push({ label: changeLabel(k), delta: delta(k) })
  return out.sort((a, b) => Number(b.delta > 0) - Number(a.delta > 0))
}

/** The empty box: the host itself (when it keeps its own classes), then each group's best (`byWorth`; none without the key, none that may not be in the game), each capped. */
export function donorDefaultList(fitted: readonly DonorFitted[], hostName: string | undefined, by: DonorRankBy): DonorFitted[] {
  const key = (d: DonorFitted): number | undefined => (by === 'ratio' ? d.choice.ratio : d.choice.bulk)
  const self = hostName === undefined ? undefined : fitted.find((d) => d.fit.fit === 'clean' && d.choice.name.toLowerCase() === hostName.toLowerCase())
  const out: DonorFitted[] = self === undefined ? [] : [self]
  for (const fit of ['clean', 'narrows', 'none'] as const) {
    const ranked = fitted
      .filter((d) => d.fit.fit === fit && d !== self && d.choice.unconfirmed !== true && (key(d) ?? 0) > 0)
      .sort(byWorth(by))
    out.push(...ranked.slice(0, DONOR_DEFAULT_CAP[fit] - (fit === 'clean' && self !== undefined ? 1 : 0)))
  }
  return out
}

/** A typed search: every name holding the text, in fit order, what is out first, then A-Z, each group capped. */
export function donorSearch(fitted: readonly DonorFitted[], text: string): DonorFitted[] {
  const q = text.trim().toLowerCase()
  const hits = fitted.filter((d) => d.choice.name.toLowerCase().includes(q))
  hits.sort((a, b) => FIT_ORDER[a.fit.fit] - FIT_ORDER[b.fit.fit] || Number(a.choice.notOut === true) - Number(b.choice.notOut === true) || a.choice.name.localeCompare(b.choice.name))
  const seen: Record<DonorClassFit['fit'], number> = { clean: 0, narrows: 0, none: 0 }
  return hits.filter((d) => ++seen[d.fit.fit] <= DONOR_SEARCH_CAP[d.fit.fit])
}

/**
 * An option's second line: what the donor does to the classes, in plain words (review 2026-12-22: "Its classes leave
 * NONE" read as code), the shorter of what it leaves and what it removes first, and its DMG/delay for a weapon (on the item card, first, the item's DMG with it). Empty for a clean donor that is no weapon.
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
  const damage = d.damage === undefined ? '' : `${String(d.damage.dmg)} DMG, ${vsOwnText(d.damage.vsOwn)}`
  const ratio = d.damage !== undefined || d.choice.ratio === undefined ? '' : `DMG/delay ${d.choice.ratio.toFixed(2)}`
  return [damage, d.choice.notOut === true ? 'Not out yet' : '', classes, ratio].filter((s) => s !== '').join(' · ')
}

/** `+2 vs its own`, `same as its own`. */
function vsOwnText(n: number): string {
  return n === 0 ? 'same as its own' : `${signedText(n)} vs its own`
}

/** `+2`, `-3`, with a real minus sign. */
export const signedText = (n: number): string => (n > 0 ? `+${String(n)}` : `−${String(-n)}`)

/** A group's heading in the box. `fresh`: the empty box, whose clean group is the ranked suggestions. */
export function donorGroupLabel(fit: DonorClassFit['fit'], opts: { fresh: boolean; toolbar: boolean; by: DonorRankBy }): string {
  if (fit === 'narrows') return 'Narrows its classes'
  if (fit === 'none') return 'Leaves none of your classes'
  if (!opts.fresh) return opts.toolbar ? 'Your classes can use' : 'Keeps its classes'
  const best = opts.by === 'ratio' ? (opts.toolbar ? 'best DMG/delay' : 'most damage') : 'most HP, mana, AC and attributes'
  return opts.toolbar ? `Suggested: ${best} your classes can use` : `Suggested: itself, then the ${best}`
}

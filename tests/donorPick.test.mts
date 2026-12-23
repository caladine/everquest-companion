// The Amplification's Donor box: what it lists opened empty and typed into (src/renderer/src/features/gear/donorPick.ts;
// review 2026-12-22: the first 50 of an A-Z list were all clean junk and the marked donors never showed).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import type { GearRow } from '../src/shared/planner/gear'
import { gearRatio } from '../src/shared/planner/gearScale'
import { racesClash } from '../src/shared/planner/rules'
import type { EquipSlot } from '../src/shared/planner/types'
import { DONOR_SEARCH_CAP, bestDamageDonor, donorChanges, donorDefaultList, donorGroupLabel, donorRankBy, donorSearch, donorSecondLine, fitDonors, type DonorChoice } from '../src/renderer/src/features/gear/donorPick'

/** A one-hand weapon's slots: the test hosts and donors are weapons unless they say. */
const W: EquipSlot[] = ['PRIMARY', 'SECONDARY']
const GNOLL: DonorChoice = { name: 'Gnoll Slayer', classes: ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG'], slots: W, ratio: 15 / 40 }
const DONORS: DonorChoice[] = [
  GNOLL,
  { name: 'A Broom', classes: ['ALL'], slots: W },
  { name: 'Fine Steel Sword', classes: ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG'], slots: W, ratio: 8 / 28 },
  { name: 'Ravener Tail Whip', classes: ['ALL'], slots: W, ratio: 20 / 30 },
  { name: 'Hammer of Exoneration', classes: ['WAR', 'SHD', 'MNK', 'SHM', 'NEC'], slots: W, ratio: 4 / 60 },
  { name: 'Arydryidriyorn', classes: ['RNG'], slots: W, ratio: 12 / 21 },
  { name: 'Bracelet of Exertion', classes: ['MNK'], slots: W, bulk: 30 },
  { name: 'Lute of the Bard', classes: ['BRD'], slots: W, ratio: 30 / 30 }
]
const MINE = ['SHD', 'ROG', 'DRU']

test('OPENED EMPTY: THE ITEM ITSELF, THEN THE BEST DMG/DELAY THAT KEEPS ITS CLASSES, THEN THE MARKED ONES', () => {
  const fitted = fitDonors(DONORS, GNOLL.classes, MINE)
  const list = donorDefaultList(fitted, 'Gnoll Slayer', donorRankBy(GNOLL, false))
  assert.deepEqual(
    list.map((d) => [d.choice.name, d.fit.fit]),
    [
      ['Gnoll Slayer', 'clean'],
      ['Ravener Tail Whip', 'clean'],
      ['Fine Steel Sword', 'clean'],
      ['Hammer of Exoneration', 'narrows'],
      ['Lute of the Bard', 'none'],
      ['Arydryidriyorn', 'none']
    ],
    'A Broom (no DMG) is not suggested; the marked ones show without typing'
  )
})

test('A NON-WEAPON HOST RANKS BY HP, MANA, AC AND ATTRIBUTES; THE TOOLBAR BY DMG/DELAY', () => {
  assert.equal(donorRankBy({ name: 'Ring', classes: ['ALL'], slots: W, bulk: 10 }, false), 'bulk')
  assert.equal(donorRankBy(undefined, true), 'ratio')
  const toolbar = donorDefaultList(fitDonors(DONORS, undefined, MINE), undefined, 'ratio')
  assert.deepEqual(toolbar.map((d) => d.choice.name), ['Ravener Tail Whip', 'Gnoll Slayer', 'Fine Steel Sword', 'Hammer of Exoneration', 'Lute of the Bard', 'Arydryidriyorn'])
})

test('TYPED: EVERY NAME HOLDING THE TEXT, CLEAN FIRST, EACH GROUP CAPPED SO THE MARKED ONES STAY', () => {
  const fitted = fitDonors(DONORS, GNOLL.classes, MINE)
  assert.deepEqual(donorSearch(fitted, 'of ex').map((d) => d.choice.name), ['Hammer of Exoneration', 'Bracelet of Exertion'])
  const many: DonorChoice[] = [...Array.from({ length: 60 }, (_, i) => ({ name: `Sword ${String(i).padStart(2, '0')}`, classes: ['ALL'], slots: W })), { name: 'Sword of Monks', classes: ['MNK'], slots: W }]
  const hits = donorSearch(fitDonors(many, GNOLL.classes, MINE), 'sword')
  assert.equal(hits.length, DONOR_SEARCH_CAP.clean + 1)
  assert.equal(hits.at(-1)?.choice.name, 'Sword of Monks')
})

test('EACH OPTION SAYS IN PLAIN WORDS WHAT IT DOES TO THE CLASSES, AND ITS DMG/DELAY', () => {
  const fitted = new Map(fitDonors(DONORS, GNOLL.classes, MINE).map((d) => [d.choice.name, d]))
  assert.equal(donorSecondLine(fitted.get('Hammer of Exoneration')!), 'Leaves WAR SHD; removes PAL RNG BRD ROG · DMG/delay 0.07')
  assert.equal(donorSecondLine(fitted.get('Lute of the Bard')!), 'Only BRD could use it: none of your classes · DMG/delay 1.00')
  assert.equal(donorSecondLine(fitted.get('Bracelet of Exertion')!), 'No class could use it: the two items share no class')
  assert.equal(donorSecondLine(fitted.get('A Broom')!), '')
  assert.equal(donorGroupLabel('clean', { fresh: true, toolbar: false, by: 'ratio' }), 'Suggested: itself, then the most damage')
  assert.equal(donorGroupLabel('clean', { fresh: false, toolbar: false, by: 'ratio' }), 'Keeps its classes')
  assert.equal(donorGroupLabel('none', { fresh: true, toolbar: true, by: 'ratio' }), 'Leaves none of your classes')
})

// The planner's slot rule (shared/planner/rules.ts slotFits; owner, 2026-12-22: "Exaltation rules in general should
// already exist and apply right?"): a donor must share an equip slot with the host, or the box leaves it out.
test('A DONOR THAT SHARES NO SLOT WITH THE HOST IS LEFT OUT; ONE LISTING PRIMARY SECONDARY RANGE FITS EITHER', () => {
  const bow: DonorChoice = { name: 'Ranger Longbow', classes: ['RNG'], slots: ['RANGE'], ratio: 30 / 40 }
  const sword: DonorChoice = { name: 'Short Sword', classes: ['ALL'], slots: ['PRIMARY', 'SECONDARY'], ratio: 6 / 24 }
  const thrown: DonorChoice = { name: 'Throwing Axe', classes: ['ALL'], slots: ['PRIMARY', 'SECONDARY', 'RANGE'], ratio: 5 / 20 }
  const ring: DonorChoice = { name: 'Ring of Ice', classes: ['ALL'], slots: ['FINGER'], bulk: 10 }
  const names = (hostSlots: EquipSlot[] | undefined): string[] => fitDonors([bow, sword, thrown, ring], ['ALL'], [], { slots: hostSlots }).map((d) => d.choice.name)
  assert.deepEqual(names(['PRIMARY', 'SECONDARY']), ['Short Sword', 'Throwing Axe'], 'a 1H sword takes no Range-only bow')
  assert.deepEqual(names(['RANGE']), ['Ranger Longbow', 'Throwing Axe'], 'a bow takes no Primary/Secondary sword')
  assert.deepEqual(names(['PRIMARY', 'SECONDARY', 'RANGE']), ['Ranger Longbow', 'Short Sword', 'Throwing Axe'])
  assert.deepEqual(names([]), ['Ranger Longbow', 'Short Sword', 'Throwing Axe', 'Ring of Ice'], 'an unknown host slot vetoes nothing')
  assert.deepEqual(names(undefined), ['Ranger Longbow', 'Short Sword', 'Throwing Axe', 'Ring of Ice'], 'the toolbar, over every item')
  const noSlot: DonorChoice = { name: 'Odd Page', classes: ['ALL'], slots: [] }
  assert.deepEqual(fitDonors([noSlot], ['ALL'], [], { slots: ['FINGER'] }), [], 'a donor that states no slot is not proven to fit')
})

test('AN ALL HOST NAMES THE SHORTER LIST: WHAT A WIDE DONOR REMOVES', () => {
  const wide: DonorChoice = { name: 'Gloves of the Sword', classes: ['ALL', 'EXCEPT', 'NEC', 'WIZ', 'MAG', 'ENC'], slots: W }
  const [d] = fitDonors([wide], ['ALL'], [])
  assert.equal(donorSecondLine(d), 'Removes ENC MAG NEC WIZ')
})

// WHAT A DONOR IS WORTH against the item's own exaltation (owner, 2026-12-23, on the wiki's donor panel), over the shipped
// items. The wiki's own panel for Blood's Unity that day: Herbalist's Spade, "25 -> 27 DMG, +2 vs own", -3 on each attribute
// and on each of the five resists.
const GEAR = buildGearIndex(itemsJson as unknown as ItemDbFile).rows
const rowOf = (name: string): GearRow => {
  const r = GEAR.find((x) => x.name === name)
  assert.ok(r, `${name} is in the gear index`)
  return r
}
const choice = (r: GearRow, more: Partial<DonorChoice> = {}): DonorChoice => ({ name: r.name, classes: r.classes, slots: r.slots, row: r, ratio: gearRatio(r.stats), ...more })
const UNITY = rowOf("Blood's Unity")
const fitTo = (host: GearRow, donors: DonorChoice[]): ReturnType<typeof fitDonors> => fitDonors(donors, host.classes, ['BER', 'MNK', 'ROG'], { slots: host.slots, row: host })

test("BLOOD'S UNITY WITH HERBALIST'S SPADE: 27 DMG, +2 vs its own, and 3 less of every attribute and resist, as the wiki reads it", () => {
  const spade = rowOf("Herbalist's Spade")
  const fitted = fitTo(UNITY, [choice(UNITY), choice(spade)])
  assert.deepEqual(fitted.map((d) => d.damage), [{ dmg: 25, vsOwn: 0 }, { dmg: 27, vsOwn: 2 }])
  assert.match(donorSecondLine(fitted[1]), /^27 DMG, \+2 vs its own/)
  assert.match(donorSecondLine(fitted[0]), /^25 DMG, same as its own/)
  assert.deepEqual(donorChanges(UNITY, spade), [{ label: 'all attributes', delta: -3 }, { label: 'all resists', delta: -3 }])
  assert.deepEqual(donorChanges(UNITY, UNITY), [])
  assert.equal(bestDamageDonor(fitted)?.choice.name, "Herbalist's Spade")
})

test('BEST DAMAGE: never one that takes a class, may not be in the game, or is no better than its own', () => {
  const spade = choice(rowOf("Herbalist's Spade"))
  const narrow = choice(rowOf('Meljeldin, Bane of Giants'))
  assert.ok((fitTo(UNITY, [narrow])[0].damage?.vsOwn ?? 0) > 2, 'it hits harder than the spade')
  assert.equal(bestDamageDonor(fitTo(UNITY, [choice(UNITY), narrow, spade]))?.choice.name, "Herbalist's Spade")
  assert.equal(bestDamageDonor(fitTo(UNITY, [choice(UNITY), { ...spade, unconfirmed: true }])), undefined)
  assert.equal(bestDamageDonor(fitTo(UNITY, [choice(UNITY)])), undefined)
})

test('NOT OUT YET: never suggested; typed, it is listed after what is out and says so', () => {
  const spade = choice(rowOf("Herbalist's Spade"), { unconfirmed: true, notOut: true })
  const fitted = fitTo(UNITY, [choice(UNITY), spade, choice(rowOf('Serrated Dragon Tooth'))])
  assert.deepEqual(donorDefaultList(fitted, UNITY.name, 'ratio').map((d) => d.choice.name), ["Blood's Unity", 'Serrated Dragon Tooth'])
  assert.deepEqual(donorSearch(fitted, 'e').map((d) => d.choice.name), ['Serrated Dragon Tooth', "Herbalist's Spade"])
  assert.match(donorSecondLine(donorSearch(fitted, 'spade')[0]), /Not out yet/)
})

test('RACES MUST MEET: Coldain Crossbow (NONE) is no donor; ALL, EXCEPT and an unstated list veto nothing', () => {
  assert.deepEqual(rowOf('Coldain Crossbow').races, ['NONE'])
  assert.deepEqual(fitTo(UNITY, [choice(rowOf('Coldain Crossbow'))]), [])
  assert.equal(racesClash(['HUM', 'ERU'], ['DEF']), true)
  assert.equal(racesClash(['HUM', 'ERU'], ['ERU', 'DEF']), false)
  assert.equal(racesClash(['ALL', 'EXCEPT', 'IKS'], ['IKS']), false, 'an exclusion is not read')
  assert.equal(racesClash([], ['IKS']), false)
})

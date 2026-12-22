// The Amplification's Donor box: what it lists opened empty and typed into (src/renderer/src/features/gear/donorPick.ts;
// review 2026-12-22: the first 50 of an A-Z list were all clean junk and the marked donors never showed).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DONOR_SEARCH_CAP, donorDefaultList, donorGroupLabel, donorRankBy, donorSearch, donorSecondLine, fitDonors, type DonorChoice } from '../src/renderer/src/features/gear/donorPick'

const GNOLL: DonorChoice = { name: 'Gnoll Slayer', classes: ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG'], ratio: 15 / 40 }
const DONORS: DonorChoice[] = [
  GNOLL,
  { name: 'A Broom', classes: ['ALL'] },
  { name: 'Fine Steel Sword', classes: ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG'], ratio: 8 / 28 },
  { name: 'Ravener Tail Whip', classes: ['ALL'], ratio: 20 / 30 },
  { name: 'Hammer of Exoneration', classes: ['WAR', 'SHD', 'MNK', 'SHM', 'NEC'], ratio: 4 / 60 },
  { name: 'Arydryidriyorn', classes: ['RNG'], ratio: 12 / 21 },
  { name: 'Bracelet of Exertion', classes: ['MNK'], bulk: 30 },
  { name: 'Lute of the Bard', classes: ['BRD'], ratio: 30 / 30 }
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
  assert.equal(donorRankBy({ name: 'Ring', classes: ['ALL'], bulk: 10 }, false), 'bulk')
  assert.equal(donorRankBy(undefined, true), 'ratio')
  const toolbar = donorDefaultList(fitDonors(DONORS, undefined, MINE), undefined, 'ratio')
  assert.deepEqual(toolbar.map((d) => d.choice.name), ['Ravener Tail Whip', 'Gnoll Slayer', 'Fine Steel Sword', 'Hammer of Exoneration', 'Lute of the Bard', 'Arydryidriyorn'])
})

test('TYPED: EVERY NAME HOLDING THE TEXT, CLEAN FIRST, EACH GROUP CAPPED SO THE MARKED ONES STAY', () => {
  const fitted = fitDonors(DONORS, GNOLL.classes, MINE)
  assert.deepEqual(donorSearch(fitted, 'of ex').map((d) => d.choice.name), ['Hammer of Exoneration', 'Bracelet of Exertion'])
  const many: DonorChoice[] = [...Array.from({ length: 60 }, (_, i) => ({ name: `Sword ${String(i).padStart(2, '0')}`, classes: ['ALL'] })), { name: 'Sword of Monks', classes: ['MNK'] }]
  const hits = donorSearch(fitDonors(many, GNOLL.classes, MINE), 'sword')
  assert.equal(hits.length, DONOR_SEARCH_CAP.clean + 1)
  assert.equal(hits.at(-1)?.choice.name, 'Sword of Monks')
})

test('EACH OPTION SAYS IN PLAIN WORDS WHAT IT DOES TO THE CLASSES, AND ITS DMG/DELAY', () => {
  const fitted = new Map(fitDonors(DONORS, GNOLL.classes, MINE).map((d) => [d.choice.name, d]))
  assert.equal(donorSecondLine(fitted.get('Hammer of Exoneration')!), 'Leaves WAR SHD; removes PAL RNG BRD ROG · DMG/delay 0.07')
  assert.equal(donorSecondLine(fitted.get('Lute of the Bard')!), 'Only BRD could use it: none of your classes; removes WAR PAL RNG SHD ROG · DMG/delay 1.00')
  assert.equal(donorSecondLine(fitted.get('Bracelet of Exertion')!), 'No class could use it: the two items share no class')
  assert.equal(donorSecondLine(fitted.get('A Broom')!), '')
  assert.equal(donorGroupLabel('clean', { fresh: true, toolbar: false, by: 'ratio' }), 'Suggested: itself, then the best DMG/delay')
  assert.equal(donorGroupLabel('clean', { fresh: false, toolbar: false, by: 'ratio' }), 'Keeps its classes')
  assert.equal(donorGroupLabel('none', { fresh: true, toolbar: true, by: 'ratio' }), 'Leaves none of your classes')
})

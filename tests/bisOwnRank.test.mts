// A WORN ITEM'S OWN RANK AGAINST THE SLIDER'S on both Best in slot sheets (Malkil, 2026-12-28; src/shared/planner/ownRank.ts):
// with "Keep higher ranks" on, an equipped item above the slider is chosen, scored, totalled and shown at its own rank, each
// worn copy by its own; below the slider the card says it can be upgraded, unless a better item goes there.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultBisPrefs, sanitizeBisPrefs } from '../src/renderer/src/features/gear/bisPrefs'
import { gearByKey, petWornRows } from '../src/shared/pets/petPlan'
import { petSheet, type PetSheet } from '../src/shared/pets/petSheet'
import { buildBisSheet, cellScore, type BisOptions, type BisSheet } from '../src/shared/planner/bisSheet'
import type { GearRow } from '../src/shared/planner/gear'
import { scaleGearRow } from '../src/shared/planner/gearScale'
import { countedState, markOwnRank, mergedSince, upgradeTo, wornRanks, type WornRanks } from '../src/shared/planner/ownRank'
import { BOARD_STATS, uniformBoard } from '../src/shared/planner/tierChips'
import { conversionsFor, deriveChips, type TierModel } from '../src/shared/planner/tierWeights'
import type { PlanSlotId } from '../src/shared/planner/types'

const row = (name: string, slots: string[], stats: Record<string, number>, more: Partial<GearRow> = {}): GearRow =>
  ({ key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots, classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats, effects: [], ...more }) as unknown as GearRow
const at = (full: number): { full: number; fraction: number } => ({ full, fraction: 0 })
const LORE = { flags: ['Lore Equipped'] }

const conv = conversionsFor([], 55)
const MODEL: TierModel = { conv, melee: { level: 55, classes: [], ambidexterity: false }, units: Object.fromEntries(BOARD_STATS.map((c) => [c, 1])) as TierModel['units'], typicalBudget: new Map(), valuesOf: (it) => deriveChips(it, conv, 55) }
const SETUP = { board: { ...uniformBoard('Off'), AC: 'S', HASTE: 'S' } as const, step: 4 as const, split: false, caps: {} }

/** What useBisSheet's `useWorn` makes of a dump: each worn copy at its counted rank. */
function ranksOf(rows: GearRow[], worn: [PlanSlotId, string, number][], slider: number, on = true): WornRanks | undefined {
  return wornRanks(worn.map(([cell, name, tier]) => {
    const base = rows.find((r) => r.name === name)!
    return [cell, markOwnRank(scaleGearRow(base, countedState(at(slider), tier, on)), at(slider), tier, on)] as const
  }))
}
function sheet(rows: GearRow[], worn: [PlanSlotId, string, number][], slider: number, more: Partial<BisOptions> = {}): BisSheet {
  const held = new Map<string, number>()
  for (const [, name] of worn) held.set(name.toLowerCase(), (held.get(name.toLowerCase()) ?? 0) + 1)
  return buildBisSheet({ rows: rows.map((r) => scaleGearRow(r, at(slider))), setup: SETUP, model: MODEL, classes: [], held, wornRanks: ranksOf(rows, worn, slider), ...more })
}
const cellOf = (s: BisSheet, cell: PlanSlotId): BisSheet['cells'][number] => s.cells.find((c) => c.cell === cell)!
const pickIn = (s: BisSheet, cell: PlanSlotId): [string | undefined, number | undefined] => [cellOf(s, cell).pick?.row.name, cellOf(s, cell).pick?.row.ownRank]

test('the rank a copy is read at: its own only above the slider with the switch on, part steps included', () => {
  assert.deepEqual(countedState(at(7), 10, true), at(10))
  assert.deepEqual(countedState(at(7), 10, false), at(7))
  assert.deepEqual(countedState(at(7), 7, true), at(7))
  assert.deepEqual(countedState({ full: 7, fraction: 60 }, 7, true), { full: 7, fraction: 60 })
  assert.deepEqual(countedState({ full: 7, fraction: 60 }, 8, true), at(8))
  assert.deepEqual(countedState(at(3), undefined, true), at(3))
})

test('can be upgraded: only below the slider, and never an item that cannot be leveled', () => {
  assert.equal(upgradeTo({}, { tier: 3 }, 7), 7)
  assert.equal(upgradeTo({}, {}, 7), 7, 'no +N is +0')
  assert.equal(upgradeTo({}, { tier: 7 }, 7), undefined)
  assert.equal(upgradeTo({}, { tier: 10 }, 7), undefined)
  assert.equal(upgradeTo({ notUpgradeable: true }, {}, 7), undefined)
})

test('an item the log merged higher since its rank was read is never called upgradeable', () => {
  const merged = (tier: number, lastAt: number) => ({ belt: { key: 'belt', name: 'Belt', tier, merges: 1, firstAt: lastAt, lastAt } })
  // the owner's pet: Belt +10 in its last check, a +11 made after it, which may be the one it wears
  assert.equal(mergedSince(merged(11, 200), 'Belt +10', 10, 100), true)
  assert.equal(upgradeTo({}, { tier: 10, mergedSince: true }, 11), undefined)
  assert.equal(mergedSince(merged(11, 50), 'Belt +10', 10, 100), false, 'made before the check, which still saw +10')
  assert.equal(mergedSince(merged(3, 200), 'Belt +10', 10, 100), false, 'a lower copy climbing says nothing')
  assert.equal(mergedSince(null, 'Belt +10', 10, 100), false)
  assert.equal(mergedSince(merged(11, 200), 'Belt +10', 10, null), false)
})

test('a worn item above the slider is chosen, scored and totalled at the rank it shows', () => {
  const rows = [row('My Helm', ['HEAD'], { AC: 20 }, LORE), row('New Helm', ['HEAD'], { AC: 22 }, LORE), row('Cap', ['HEAD'], { AC: 10 }, LORE)]
  const worn: [PlanSlotId, string, number][] = [['HEAD', 'My Helm', 10]]
  const off = sheet(rows, worn, 2, { wornRanks: undefined })
  assert.deepEqual(pickIn(off, 'HEAD'), ['New Helm', undefined], 'like for like the new one is better')
  const on = sheet(rows, worn, 2)
  assert.deepEqual(pickIn(on, 'HEAD'), ['My Helm', 10], 'at +10 mine is better than the new one at +2')
  const pick = cellOf(on, 'HEAD').pick!
  assert.deepEqual(pick.row.stats, scaleGearRow(rows[0], at(10)).stats)
  assert.equal(pick.score, cellScore(pick.row, 'HEAD', cellOf(on, 'HEAD'), { setup: SETUP, model: MODEL, classes: [] }).score, 'the hover reads the same')
  assert.equal(on.totals.AC, on.cells.reduce((sum, c) => sum + (c.pick?.row.stats.AC ?? 0), 0))
  assert.ok(Math.abs(on.total - on.cells.reduce((sum, c) => sum + (c.pick?.score ?? 0), 0)) < 0.05)
})

test('two worn copies at two ranks: each place reads its own', () => {
  const rows = [row('Band', ['FINGER'], { AC: 20 })]
  const s = sheet(rows, [['FINGER', 'Band', 3], ['FINGER2', 'Band', 10]], 5)
  assert.deepEqual([pickIn(s, 'FINGER'), pickIn(s, 'FINGER2')], [['Band', undefined], ['Band', 10]])
  assert.equal(cellOf(s, 'FINGER').pick?.row.stats.AC, scaleGearRow(rows[0], at(5)).stats.AC, 'the +3 one like for like, at the slider')
  // Both above it, at two ranks: neither borrows the other's.
  const both = sheet(rows, [['FINGER', 'Band', 7], ['FINGER2', 'Band', 10]], 5)
  assert.deepEqual([pickIn(both, 'FINGER'), pickIn(both, 'FINGER2')], [['Band', 7], ['Band', 10]])
})

test("one worn copy and one in a bag: the worn one's rank is never counted twice, and only haste is no reason to move it", () => {
  const rows = [row('Band', ['FINGER'], { HASTE: 20 }), row('Plain', ['FINGER'], { AC: 1 }, LORE)]
  const s = sheet(rows, [['FINGER2', 'Band', 10]], 2, { held: new Map([['band', 2]]) })
  const kept = s.cells.filter((c) => c.pick?.row.ownRank === 10)
  assert.deepEqual(kept.map((c) => c.cell), ['FINGER2'])
  assert.equal(s.totals.HASTE, scaleGearRow(rows[0], at(10)).stats.HASTE)
})

test('a single worn copy the sheet moves to another place keeps its rank there', () => {
  const rows = [row('Plate', ['CHEST'], { AC: 20 }, LORE)]
  assert.deepEqual(pickIn(sheet(rows, [['ANY1', 'Plate', 10]], 2, { locked: { CHEST: 'plate' } }), 'CHEST'), ['Plate', 10])
})

test('nothing above the slider, or the switch off: no ranks, so the sheet is the one it was', () => {
  const rows = [row('Band', ['FINGER'], { AC: 20 })]
  assert.equal(ranksOf(rows, [['FINGER', 'Band', 5]], 5), undefined)
  assert.equal(ranksOf(rows, [['FINGER', 'Band', 10]], 5, false), undefined)
})

test('the switch is off by default and is stored', () => {
  assert.equal(defaultBisPrefs().keepRank, false)
  assert.equal(sanitizeBisPrefs({}).keepRank, false)
  assert.equal(sanitizeBisPrefs({ keepRank: true }).keepRank, true)
})

// ---- the pets' sheet ------------------------------------------------------------------------

const petRows = (rows: GearRow[]): GearRow[] => rows.map((r) => ({ ...r, classes: ['WAR'] as never }))
function pets(rows: GearRow[], items: { slot: string; name: string }[], slider: number, keepRank: boolean, worn = petWornRows({ ts: 1, items }, gearByKey(rows))): PetSheet {
  return petSheet({ rows, state: at(slider), worn, storage: [], rule: { pairs: [['WAR', 'BST']] as never[], mine: ['WAR'] as never[] }, slots: 2, mode: 'tank', ctx: { baseHit: 40, dw: 0.55, cleave: 0.25 }, admit: () => true, excluded: new Set(), keepRank })
}

test("the pet's item above the slider: the same rule, chosen and scored at its own rank", () => {
  const rows = petRows([row('My Helm', ['HEAD'], { AC: 20 }, LORE), row('New Helm', ['HEAD'], { AC: 22 }, LORE)])
  const items = [{ slot: 'Head', name: 'My Helm +10' }]
  assert.equal(pets(rows, items, 2, false).cards[0].pick?.cand.row.name, 'New Helm')
  const [card] = pets(rows, items, 2, true).cards
  assert.deepEqual([card.pick?.cand.row.name, card.pick?.cand.row.ownRank, card.worn?.tier], ['My Helm', 10, 10])
  assert.equal(card.pick?.score, card.worn?.item?.score)
  const s = pets(rows, items, 2, true)
  assert.equal(s.total, s.now, 'the set is what it wears')
})

test("the pet's two copies at two ranks each keep their own, and the lower one can be upgraded", () => {
  const rows = petRows([row('Band', ['FINGER'], { AC: 20 })])
  const s = pets(rows, [{ slot: 'Fingers', name: 'Band +3' }, { slot: 'Fingers', name: 'Band +10' }], 5, true)
  const seen = s.cards.map((c) => [c.worn?.tier, c.pick?.cand.row.ownRank, upgradeTo(c.pick!.cand.row, c.worn, 5)])
  assert.deepEqual(seen.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)), [[3, undefined, 5], [10, 10, undefined]])
})

test("the pet's sheet carries the mark from its rows to the card", () => {
  const rows = petRows([row('Belt', ['WAIST'], { AC: 20 }, LORE)])
  const worn = petWornRows({ ts: 1, items: [{ slot: 'Waist', name: 'Belt +10' }] }, gearByKey(rows))
  const card = (marked: boolean): PetSheet['cards'][number] => pets(rows, [], 11, false, marked ? worn.map((w) => ({ ...w, mergedSince: true as const })) : worn).cards[0]
  assert.equal(upgradeTo(card(false).pick!.cand.row, card(false).worn, 11), 11)
  assert.equal(upgradeTo(card(true).pick!.cand.row, card(true).worn, 11), undefined)
})

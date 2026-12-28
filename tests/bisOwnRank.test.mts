// A WORN ITEM'S OWN RANK AGAINST THE SLIDER'S on both Best in slot sheets (Malkil, 2026-12-28; src/shared/planner/ownRank.ts):
// with "Keep higher ranks" on, an equipped item above the slider is chosen, scored, totalled and shown at its own rank, each
// worn copy by its own; below the slider the card says it can be upgraded, unless a better item goes there.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultBisPrefs, sanitizeBisPrefs } from '../src/renderer/src/features/gear/bisPrefs'
import { leftOutText, leftOutTotals, sheetWornCell, wornCell } from '../src/renderer/src/features/gear/gearCompare'
import { gearByKey, petWornRows } from '../src/shared/pets/petPlan'
import { petSheet, type PetSheet } from '../src/shared/pets/petSheet'
import { buildBisSheet, cellScore, type BisOptions, type BisSheet } from '../src/shared/planner/bisSheet'
import type { GearRow } from '../src/shared/planner/gear'
import { scaleGearRow } from '../src/shared/planner/gearScale'
import { countedState, markOwnRank, mergedSince, upgradeTo, wornRanks, type WornRanks } from '../src/shared/planner/ownRank'
import { BOARD_STATS, uniformBoard } from '../src/shared/planner/tierChips'
import { conversionsFor, deriveChips, type TierModel } from '../src/shared/planner/tierWeights'
import { exaltationRecord } from '../src/shared/planner/wornEffect'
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

// ---- a worn +11 whose Amplification slot is filled, at the slider's +11 ------------------------

/** The Gear sheet over an inventory export's worn copies, as useBisSheet reads them, and each worn copy's score in its cell. */
function dumpSheet(rows: GearRow[], hosts: { slot: PlanSlotId; name: string; tier?: number; amplified?: true; amplifiedBy?: string; wornSocket?: string | null }[], amplifiedBox = false, slider = 11): { s: BisSheet; wornScore: (cell: PlanSlotId) => number } {
  const state = { ...at(slider), ...(amplifiedBox ? { amplified: true } : {}) }
  const byKey = new Map(rows.map((r) => [r.key, r]))
  const worn = new Map(hosts.map((h) => [h.slot, sheetWornCell({ ...h, key: h.name.toLowerCase() }, byKey, state, false).row!]))
  const held = new Map<string, number>()
  for (const r of worn.values()) held.set(r.key, (held.get(r.key) ?? 0) + 1)
  const s = buildBisSheet({ rows: rows.map((r) => scaleGearRow(r, state)), setup: SETUP, model: MODEL, classes: [], held, wornRanks: wornRanks(worn) })
  return { s, wornScore: (cell) => cellScore(worn.get(cell)!, cell, cellOf(s, cell), { setup: SETUP, model: MODEL, classes: [] }).score }
}
const HELM = row('My Helm', ['HEAD'], { AC: 20 }, LORE)
const AMPED = { slot: 'HEAD', name: 'My Helm', tier: 11, amplified: true, amplifiedBy: 'My Helm' } as const

test('a worn amplified +11 that is the pick scores the same on both lines of its card, the Amplified box on or off', () => {
  for (const box of [false, true]) {
    const { s, wornScore } = dumpSheet([HELM, row('Cap', ['HEAD'], { AC: 10 }, LORE)], [AMPED], box)
    assert.equal(cellOf(s, 'HEAD').pick?.row.name, 'My Helm')
    assert.equal(cellOf(s, 'HEAD').pick?.score, wornScore('HEAD'), `box ${String(box)}`)
    assert.equal(s.totals.AC, s.cells.reduce((sum, c) => sum + (c.pick?.row.stats.AC ?? 0), 0), 'the total counts it too')
  }
})

test('a worn amplified +11 is never passed over for an item its card scores lower', () => {
  const rows = [HELM, row('New Helm', ['HEAD'], { AC: 21 }, LORE)]
  const { s, wornScore } = dumpSheet(rows, [AMPED])
  assert.equal(cellOf(s, 'HEAD').pick?.row.name, 'My Helm')
  assert.ok(cellOf(s, 'HEAD').runnersUp[0].score < wornScore('HEAD'))
  assert.equal(cellOf(dumpSheet(rows, [AMPED], true).s, 'HEAD').pick?.row.name, 'New Helm', 'with the box on the new one is amplified too, and wins')
  assert.equal(cellOf(dumpSheet(rows, [{ slot: 'HEAD', name: 'My Helm', tier: 11 }]).s, 'HEAD').pick?.row.name, 'New Helm', 'an empty slot adds nothing')
})

test("another item's exaltation in the worn copy's slot: the pick reads that one, not the slider's", () => {
  const { s, wornScore } = dumpSheet([HELM, row('Donor', ['HEAD'], { AC: 5 }, LORE)], [{ ...AMPED, amplifiedBy: 'Donor' }], true)
  assert.deepEqual([cellOf(s, 'HEAD').pick?.row.name, cellOf(s, 'HEAD').pick?.score], ['My Helm', wornScore('HEAD')])
})

test('two worn copies, one amplified: only its own place counts the amplification', () => {
  const { s, wornScore } = dumpSheet([row('Band', ['FINGER'], { AC: 20 })], [{ slot: 'FINGER', name: 'Band', tier: 11 }, { slot: 'FINGER2', name: 'Band', tier: 11, amplified: true, amplifiedBy: 'Band' }])
  assert.deepEqual([cellOf(s, 'FINGER').pick?.score, cellOf(s, 'FINGER2').pick?.score], [wornScore('FINGER'), wornScore('FINGER2')])
  assert.ok(wornScore('FINGER2') > wornScore('FINGER'))
})

test('the switch is off by default and is stored', () => {
  assert.equal(defaultBisPrefs().keepRank, false)
  assert.equal(sanitizeBisPrefs({}).keepRank, false)
  assert.equal(sanitizeBisPrefs({ keepRank: true }).keepRank, true)
})

// ---- the pets' sheet ------------------------------------------------------------------------

const petRows = (rows: GearRow[]): GearRow[] => rows.map((r) => ({ ...r, classes: ['WAR'] as never }))
function pets(rows: GearRow[], items: { slot: string; name: string; mergedSince?: true }[], slider: number, keepRank: boolean): PetSheet {
  const worn = petWornRows({ ts: 1, items }, gearByKey(rows)).map((w, i) => ({ ...w, mergedSince: items[i].mergedSince }))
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
  const card = (mergedSince?: true): PetSheet['cards'][number] => pets(rows, [{ slot: 'Waist', name: 'Belt +10', mergedSince }], 11, false).cards[0]
  assert.equal(upgradeTo(card().pick!.cand.row, card().worn, 11), 11)
  assert.equal(upgradeTo(card(true).pick!.cand.row, card(true).worn, 11), undefined)
})

// ---- the Worn socket (owner, 2026-12-28: another item's exaltation counts on neither side) -----

const GOLEM = row('Golem Plate', ['CHEST'], { AC: 5 }, { ...LORE, worn: { name: 'Golem Plating', stats: { AC: 12 } } })
const RAGE = row('Rager', ['PRIMARY'], { AC: 4, HASTE: 40 }, { ...LORE, worn: { name: 'Seething Fury', stats: { AC: 9 }, all: { HASTE: 40, AC: 9 }, same: ['HASTE'] } })
const RING = row('Ring', ['FINGER'], { AC: 20 })

test("another item's exaltation in the Worn socket counts for neither the Worn line nor the pick, at the slider and at +11 amplified", () => {
  for (const [slider, more] of [[2, {}], [11, {}], [11, { tier: 11, amplified: true, amplifiedBy: 'My Helm' }]] as const) {
    const { s, wornScore } = dumpSheet([HELM, GOLEM], [{ slot: 'HEAD', name: 'My Helm', ...more, wornSocket: 'Golem Plate' }], false, slider)
    const plain = dumpSheet([HELM, GOLEM], [{ slot: 'HEAD', name: 'My Helm', ...more }], false, slider)
    assert.equal(cellOf(s, 'HEAD').pick?.row.name, 'My Helm')
    assert.equal(cellOf(s, 'HEAD').pick?.score, wornScore('HEAD'), `slider ${String(slider)}`)
    assert.equal(wornScore('HEAD'), plain.wornScore('HEAD'))
    assert.equal(s.totals.AC, plain.s.totals.AC)
  }
})

test("an item's own exaltation, or none printed, reads as the item itself; its own effect still counts, once", () => {
  for (const [item, slot] of [[GOLEM, 'CHEST'], [RAGE, 'PRIMARY']] as const) {
    for (const wornSocket of [item.name, undefined]) {
      const { s, wornScore } = dumpSheet([item], [{ slot, name: item.name, wornSocket }], false, 2)
      assert.equal(cellOf(s, slot).pick?.score, wornScore(slot), `${item.name} ${String(wornSocket)}`)
    }
  }
  const byKey = new Map([[GOLEM.key, GOLEM], [HELM.key, HELM]])
  const helm = { slot: 'HEAD', name: 'My Helm', key: HELM.key, wornSocket: 'Golem Plate' } as const
  assert.deepEqual(sheetWornCell({ slot: 'CHEST', name: 'Golem Plate', key: GOLEM.key, wornSocket: 'Golem Plate' }, byKey, at(2), false).row?.worn, GOLEM.worn)
  assert.equal(sheetWornCell(helm, byKey, at(2), false).row?.worn, undefined)
  assert.equal(wornCell(helm, byKey, at(2)).row?.worn?.name, 'Golem Plating', 'the Gear tab still shows what is really worn')
})

test("two worn copies, one with another item's exaltation: both read alike, a kept rank too", () => {
  const { s, wornScore } = dumpSheet([RING, GOLEM], [{ slot: 'FINGER', name: 'Ring', wornSocket: 'Golem Plate' }, { slot: 'FINGER2', name: 'Ring', wornSocket: null }], false, 2)
  for (const cell of ['FINGER', 'FINGER2'] as const) assert.equal(cellOf(s, cell).pick?.score, wornScore(cell), cell)
  const kept = sheetWornCell({ slot: 'FINGER', name: 'Ring', key: RING.key, tier: 10, wornSocket: 'Golem Plate' }, new Map([[RING.key, RING], [GOLEM.key, GOLEM]]), at(2), true)
  assert.deepEqual([kept.row?.ownRank, kept.row?.worn], [10, undefined])
})

test('what is left out is said, and only then', () => {
  const byKey = new Map([HELM, GOLEM, RING].map((r) => [r.key, r]))
  const read = (more: { slot?: PlanSlotId; wornSocket?: string | null }): ReturnType<typeof sheetWornCell> => sheetWornCell({ slot: 'HEAD', name: 'My Helm', key: HELM.key, ...more }, byKey, at(2), false)
  const cell = read({ wornSocket: 'Golem Plate' })
  assert.equal(leftOutText(cell), 'Not counted: +12 AC from the Golem Plate exaltation in it, which can go in another item.')
  assert.equal(leftOutTotals(new Map([['HEAD', cell]])), 'Worn does not count exaltations from other items: Golem Plate +12 AC (HEAD).')
  const listed = row('Salvaged Plating (Exaltation)', ['CHEST'], {}, { worn: GOLEM.worn })
  const alone = sheetWornCell({ slot: 'HEAD', name: 'My Helm', key: HELM.key, wornSocket: 'Salvaged Plating' }, new Map([HELM, listed].map((r) => [r.key, r])), at(2), false)
  assert.deepEqual(alone.leftOut, { item: 'Salvaged Plating', adds: '+12 AC' }, 'an item the data lists only as its exaltation')
  for (const none of [{}, { wornSocket: null }, { wornSocket: 'My Helm' }, { wornSocket: 'Ring' }, { wornSocket: 'Unknown Thing' }, { slot: 'AMMO', wornSocket: 'Golem Plate' }] as const) assert.equal(read(none).leftOut, undefined, JSON.stringify(none))
  assert.equal(leftOutTotals(new Map([['HEAD', read({})]])), undefined)
})

test("the Gear hover finds an exaltation the item data lists only as itself (Salvaged Golem Plating)", () => {
  const listed = row('Salvaged Golem Plating (Exaltation)', ['CHEST'], {}, { worn: GOLEM.worn })
  const byKey = new Map([HELM, listed].map((r) => [r.key, r]))
  assert.deepEqual(wornCell({ slot: 'HEAD', name: 'My Helm', key: HELM.key, wornSocket: 'Salvaged Golem Plating' }, byKey, at(2)).row?.worn, GOLEM.worn)
  // the Character tab's index is asked the same way
  assert.equal(exaltationRecord('Salvaged Golem Plating', (key) => byKey.get(key)), listed)
  assert.equal(exaltationRecord('My Helm', (key) => byKey.get(key)), HELM, 'the item itself first')
  assert.equal(exaltationRecord('Nothing Known', (key) => byKey.get(key)), undefined)
})

test("the Gear hover counts an item's own exaltation once: what its stats already show is not added again", () => {
  const byKey = new Map([[RAGE.key, RAGE], [HELM.key, HELM]])
  assert.deepEqual(wornCell({ slot: 'PRIMARY', name: 'Rager', key: RAGE.key, wornSocket: 'Rager' }, byKey, at(2)).row?.worn, RAGE.worn)
  assert.deepEqual(wornCell({ slot: 'HEAD', name: 'My Helm', key: HELM.key, wornSocket: 'Rager' }, byKey, at(2)).row?.worn?.stats, { HASTE: 40, AC: 9 }, 'moved, the whole effect counts')
})

test('an emptied Worn socket: the pick reads that very copy, so one item has one score on its card', () => {
  for (const [item, slot] of [[GOLEM, 'CHEST'], [RAGE, 'PRIMARY']] as const) {
    const { s, wornScore } = dumpSheet([item], [{ slot, name: item.name, wornSocket: null }], false, 2)
    assert.equal(cellOf(s, slot).pick?.score, wornScore(slot), item.name)
    assert.equal(cellOf(s, slot).pick?.row.worn, undefined)
    assert.ok(wornScore(slot) < dumpSheet([item], [{ slot, name: item.name }], false, 2).wornScore(slot))
  }
  const other = row('Plate', ['CHEST'], { AC: 10 }, LORE)
  assert.equal(cellOf(dumpSheet([GOLEM, other], [{ slot: 'CHEST', name: 'Golem Plate' }], false, 2).s, 'CHEST').pick?.row.name, 'Golem Plate')
  assert.equal(cellOf(dumpSheet([GOLEM, other], [{ slot: 'CHEST', name: 'Golem Plate', wornSocket: null }], false, 2).s, 'CHEST').pick?.row.name, 'Plate', 'without its effect the other is better')
  const cell = sheetWornCell({ slot: 'CHEST', name: 'Golem Plate', key: GOLEM.key, wornSocket: null }, new Map([[GOLEM.key, GOLEM]]), at(2), false)
  assert.equal(leftOutText(cell), 'Not counted: its own +12 AC, because its worn exaltation was taken out.')
  assert.equal(leftOutTotals(new Map([['CHEST', cell]])), undefined, 'nothing that is on the character is left out')
  assert.equal(leftOutText(sheetWornCell({ slot: 'HEAD', name: 'My Helm', key: HELM.key, wornSocket: null }, new Map([[HELM.key, HELM]]), at(2), false)), undefined, 'no worn effect to miss')
})

test('two worn copies, one with its Worn socket emptied: each place reads its own copy', () => {
  const band = row('Band', ['FINGER'], { AC: 20 }, { worn: { name: 'Regeneration', stats: { AC: 3 } } })
  for (const slider of [2, 11]) {
    const { s, wornScore } = dumpSheet([band], [{ slot: 'FINGER', name: 'Band', wornSocket: null }, { slot: 'FINGER2', name: 'Band' }], false, slider)
    const seen = (['FINGER', 'FINGER2'] as const).map((c) => cellOf(s, c).pick?.row.ownEmptied)
    assert.deepEqual(seen, [true, undefined])
    assert.ok(wornScore('FINGER') < wornScore('FINGER2'))
  }
  const read = (slot: PlanSlotId, more: object): readonly [PlanSlotId, GearRow] => [slot, sheetWornCell({ slot, name: 'Band', key: band.key, tier: 11, amplified: true, amplifiedBy: 'Band', ...more }, new Map([[band.key, band]]), at(11), false).row!]
  assert.equal(wornRanks([read('FINGER', {}), read('FINGER2', { wornSocket: null })])?.elsewhere.get('band')?.row.ownEmptied, true, 'the lower copy is the one read in another place')
})

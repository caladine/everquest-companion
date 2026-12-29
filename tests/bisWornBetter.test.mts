// An empty hand against the weapon worn in it, on the real items (owner, 2026-12-29: "now the app is recommending no +11 wu in
// main hand when i have CF +7, that makes no sense, WU is still 0.2 more ratio"). With "Keep higher ranks" on, the hand is
// never left empty while the worn weapon's own ratio beats what the fists count, whatever the slider; with it off the sheet is
// like for like, and the card says why with both ratios and the ranks they are read at (`bisHandsText.wornBetterText`).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { upgradeStateForTier } from '../src/shared/itemUpgrade'
import type { ClassAbbr } from '../src/shared/classCombo'
import { buildBisSheet, type BisSheet } from '../src/shared/planner/bisSheet'
import type { PlannerInventoryHost } from '../src/shared/planner/inventorySlots'
import { wornRanks } from '../src/shared/planner/ownRank'
import { DEFAULT_STEP } from '../src/shared/planner/tierChips'
import { defaultBoard } from '../src/shared/planner/tierDefaults'
import { buildTierModel } from '../src/shared/planner/tierWeights'
import type { PlanSlotId } from '../src/shared/planner/types'
import { scaleAll } from '../src/renderer/src/features/gear/gearFilter'
import { gearRatio } from '../src/shared/planner/gearScale'
import { sheetWornCell, type WornCell } from '../src/renderer/src/features/gear/gearCompare'
import { wornBetterText } from '../src/renderer/src/features/gear/bisHandsText'

const TRIO: ClassAbbr[] = ['WAR', 'MNK', 'SHM']
const items = JSON.parse(readFileSync(new URL('../src/main/data/items.json', import.meta.url), 'utf8')) as ItemDbFile
const ALL = buildGearIndex(items).rows
const [WU, FISTS] = ["wu's fist of mastery", 'celestial fists']
const ROWS = ALL.filter((r) => r.key === WU || r.key === FISTS)
const BY_KEY = new Map(ROWS.map((r) => [r.key, r]))
const MODEL = buildTierModel(ALL, TRIO, 55, { ambidexterity: 2 })
const HELD = new Map([[WU, 2], [FISTS, 1]])

const host = (key: string, slot: 'PRIMARY' | 'SECONDARY' | 'HANDS', tier: number): PlannerInventoryHost => ({ key, name: BY_KEY.get(key)?.name ?? key, slot, tier, ...(tier === 11 ? { amplified: true } : {}) }) as unknown as PlannerInventoryHost

interface Read {
  sheet: BisSheet
  worn: Map<PlanSlotId, WornCell>
  why: (cell: PlanSlotId) => string | undefined
}

/** The sheet for the two weapons worn at `primary` and `secondary` and the fists at `hands`, the slider at `plus`. */
function read(plus: number, keep: boolean, { primary, secondary, hands }: { primary: number; secondary: number; hands: number } = { primary: 11, secondary: 10, hands: 7 }): Read {
  const state = upgradeStateForTier(plus)
  const worn = new Map<PlanSlotId, WornCell>([
    ['PRIMARY', sheetWornCell(host(WU, 'PRIMARY', primary), BY_KEY, state, keep)],
    ['SECONDARY', sheetWornCell(host(WU, 'SECONDARY', secondary), BY_KEY, state, keep)],
    ['HANDS', sheetWornCell(host(FISTS, 'HANDS', hands), BY_KEY, state, keep)]
  ])
  const sheet = buildBisSheet({ rows: scaleAll(ROWS, state), setup: { board: defaultBoard('classes', TRIO), step: DEFAULT_STEP, split: false, caps: {} }, model: MODEL, classes: TRIO, held: HELD, wornRanks: wornRanks([...worn].map(([c, w]) => [c, w.row] as const)) })
  const why = (cell: PlanSlotId): string | undefined => wornBetterText({ swing: sheet.cells.find((c) => c.cell === cell)?.swingsFromHands?.row, worn: worn.get(cell), hands: worn.get('HANDS'), plus })
  return { sheet, worn, why }
}

const pick = (r: Read, cell: PlanSlotId): string | undefined => r.sheet.cells.find((c) => c.cell === cell)?.pick?.row.key

test("Keep higher ranks on: his Wu's Fists stay in both hands at +0 and +7, and no card explains anything", () => {
  for (const plus of [0, 7]) {
    const r = read(plus, true)
    assert.deepEqual([pick(r, 'PRIMARY'), pick(r, 'SECONDARY')], [WU, WU], `slider +${String(plus)}`)
    assert.equal(r.why('PRIMARY'), undefined)
  }
})

test('Keep higher ranks on: no slider and no ranks leave a hand empty while the weapon worn in it counts the higher ratio', () => {
  let seen = 0
  const ranks = [0, 5, 7, 10, 11]
  const cases = [0, 3, 7, 9, 10, 11].flatMap((plus) => ranks.flatMap((primary) => ranks.map((hands) => ({ plus, primary, hands }))))
  for (const { plus, primary, hands } of cases) {
    const r = read(plus, true, { primary, secondary: primary, hands })
    const ratio = (cell: PlanSlotId): number => Math.round((gearRatio(r.worn.get(cell)?.row?.stats ?? {}) ?? 0) * 100) / 100
    if (ratio('PRIMARY') <= ratio('HANDS')) continue
    seen += 1
    assert.equal(pick(r, 'PRIMARY'), WU, `slider +${String(plus)}, Wu +${String(primary)}, fists +${String(hands)}`)
  }
  assert.ok(seen > 10, `${String(seen)} cases where the worn weapon counts more`)
})

test('Keep higher ranks off, both at +7: the empty hand says both ratios, their ranks, and what counts the worn one', () => {
  const r = read(7, false)
  assert.equal(pick(r, 'PRIMARY'), undefined, 'like for like the fists win')
  assert.equal(r.why('PRIMARY'), "Celestial Fists +7 ratio 1.42, Wu's Fist of Mastery +7 ratio 1.23. Your +11 is 1.64: turn on Keep higher ranks to count it.")
  assert.equal(r.why('SECONDARY'), "Celestial Fists +7 ratio 1.42, Wu's Fist of Mastery +7 ratio 1.23. Your +10 is 1.45: turn on Keep higher ranks to count it.")
})

test('the slider above the fists: the switch would not help, so the card says to keep the weapon until they are raised', () => {
  const off = read(10, false)
  assert.equal(off.why('PRIMARY'), "Celestial Fists +10 ratio 1.69, Wu's Fist of Mastery +10 ratio 1.45. Today yours are 1.42 and 1.64: keep Wu's Fist of Mastery until the upgrade.")
  const on = read(10, true)
  assert.equal(on.why('PRIMARY'), "Celestial Fists +10 ratio 1.69, Wu's Fist of Mastery +11 ratio 1.64. Today yours are 1.42 and 1.64: keep Wu's Fist of Mastery until the upgrade.")
})

test('no line when the worn weapon is not the better one today, or its rank is not known', () => {
  assert.equal(read(7, false, { primary: 7, secondary: 7, hands: 7 }).why('PRIMARY'), undefined)
  const r = read(7, false)
  const worn = { ...(r.worn.get('PRIMARY') as WornCell), mergedSince: true as const }
  assert.equal(wornBetterText({ swing: r.sheet.cells.find((c) => c.cell === 'PRIMARY')?.swingsFromHands?.row, worn, hands: r.worn.get('HANDS'), plus: 7 }), undefined)
})

// The weapon worn in Hands in the Best in slot sheet and its worn compare (src/shared/planner/bisHandsWeapon.ts,
// bisUpgrade.ts; Malkil, 2026-12-18: "if a Primary or Secondary slot is left empty, the character will use the Skill,
// Damage, Delay, and Ratio from the Celestial Fists in the empty slot(s)"). On synthetic rows: a hand is left empty
// when the fists outrank every weapon there, a better weapon is kept, the off hand beside a one-hander, a tie keeps the
// weapon, a HANDS lock to another item turns it off (one to the fists keeps the swing), and a weapon is weighed against
// the fists a bare hand swings.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ClassAbbr } from '../src/shared/classCombo'
import type { GearRow } from '../src/shared/planner/gear'
import { buildBisSheet, planBisSheet, readBisSheet, type BisOptions, type BisSheet } from '../src/shared/planner/bisSheet'
import { wornUpgrade } from '../src/shared/planner/bisUpgrade'
import { BOARD_STATS, uniformBoard, type Tier, type TierChip, type TierSetup } from '../src/shared/planner/tierChips'
import { cellValues, conversionsFor, deriveChips, type TierModel } from '../src/shared/planner/tierWeights'
import { compareRows } from '../src/renderer/src/features/gear/bisText'
import { handsWeaponText, shownPick } from '../src/renderer/src/features/gear/bisHandsText'
import type { PlanSlotId } from '../src/shared/planner/types'

function row(name: string, over: Partial<GearRow> = {}): GearRow {
  return { key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots: ['FINGER'], classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: {}, effects: [], ...over }
}

function setup(lanes: Partial<Record<TierChip, Tier>>): TierSetup {
  return { board: { ...uniformBoard('Off'), ...lanes }, step: 4, split: false, caps: {} }
}

function flatModel(classes: readonly ClassAbbr[]): TierModel {
  const conv = conversionsFor(classes, 60)
  return { conv, melee: { level: 60, classes, ambidexterity: false }, units: Object.fromEntries(BOARD_STATS.map((c) => [c, 1])) as TierModel['units'], typicalBudget: new Map(), valuesOf: (it) => deriveChips(it, conv, 60) }
}

const MONK: ClassAbbr[] = ['MNK']
const opts = (rows: GearRow[], extra: Partial<BisOptions> = {}): BisOptions => ({ rows, setup: setup({ RATIO_1H: 'S', RATIO_2H: 'S', STR: 'C' }), model: flatModel(MONK), classes: MONK, held: new Map(rows.map((r) => [r.key, 2])), ...extra })
const cellOf = (s: BisSheet, cell: PlanSlotId) => s.cells.find((c) => c.cell === cell)
const pickOf = (s: BisSheet, cell: PlanSlotId): string | undefined => cellOf(s, cell)?.pick?.row.name

const FISTS = row('Celestial Fists', { slots: ['HANDS'], skill: 'Hand to Hand', stats: { DMG: 22, DELAY: 26, STR: 20 }, flags: ['Lore Equipped'] })
const GLOVES = row('Gloves', { slots: ['HANDS'], stats: { STR: 25 } })
const weak = (name: string): GearRow => row(name, { slots: ['PRIMARY', 'SECONDARY'], skill: 'Hand to Hand', stats: { DMG: 10, DELAY: 26 } })
const STRONG = row('Strong Fist', { slots: ['PRIMARY', 'SECONDARY'], skill: 'Hand to Hand', stats: { DMG: 40, DELAY: 20 }, flags: ['Lore Equipped'] })

test('both hands left empty when the fists in Hands outrank every weapon there, and the cards say so', () => {
  const s = buildBisSheet(opts([FISTS, GLOVES, weak('Weak Fist')]))
  assert.equal(pickOf(s, 'HANDS'), 'Celestial Fists', 'Hands holds the fists over the higher-STR gloves')
  assert.equal(pickOf(s, 'PRIMARY'), undefined)
  assert.equal(pickOf(s, 'SECONDARY'), undefined)
  assert.equal(cellOf(s, 'PRIMARY')?.swingsFromHands?.row.name, 'Celestial Fists (Hands)')
  assert.equal(cellOf(s, 'SECONDARY')?.swingsFromHands?.row.name, 'Celestial Fists (Hands)')
  assert.ok(cellOf(s, 'PRIMARY')?.runnersUp.every((r) => !r.row.key.includes('#hand-swing')), 'the swing is never a runner-up')
})

test('a better weapon is kept in the main hand; the empty off hand beside it swings the fists', () => {
  const s = buildBisSheet(opts([FISTS, GLOVES, STRONG, weak('Weak Fist')]))
  assert.equal(pickOf(s, 'PRIMARY'), 'Strong Fist')
  assert.equal(pickOf(s, 'SECONDARY'), undefined)
  assert.equal(cellOf(s, 'SECONDARY')?.swingsFromHands?.row.name, 'Celestial Fists (Hands)')
  assert.equal(cellOf(s, 'PRIMARY')?.swingsFromHands, undefined)
  assert.equal(pickOf(s, 'HANDS'), 'Celestial Fists')
})

test('without a Hands weapon nothing changes: the weak weapons fill the hands, the gloves Hands', () => {
  const s = buildBisSheet(opts([GLOVES, weak('Weak Fist')]))
  assert.equal(pickOf(s, 'PRIMARY'), 'Weak Fist')
  assert.equal(pickOf(s, 'SECONDARY'), 'Weak Fist')
  assert.equal(pickOf(s, 'HANDS'), 'Gloves')
  assert.ok(s.cells.every((c) => c.swingsFromHands === undefined))
})

test('a tie keeps the weapon, and a HANDS locked to the gloves turns the fists off', () => {
  const twin = row('Twin Fist', { slots: ['PRIMARY', 'SECONDARY'], skill: 'Hand to Hand', stats: { DMG: 22, DELAY: 26 } })
  const tie = buildBisSheet(opts([FISTS, twin]))
  assert.equal(pickOf(tie, 'PRIMARY'), 'Twin Fist')
  const locked = buildBisSheet(opts([FISTS, GLOVES, weak('Weak Fist')], { locked: { HANDS: 'gloves' } }))
  assert.equal(pickOf(locked, 'HANDS'), 'Gloves')
  assert.equal(pickOf(locked, 'PRIMARY'), 'Weak Fist')
  assert.ok(locked.cells.every((c) => c.swingsFromHands === undefined))
})

test('HANDS locked to the fists themselves still lets an empty hand swing them (no weaker weapon forced in)', () => {
  const s = buildBisSheet(opts([FISTS, GLOVES, weak('Weak Fist')], { locked: { HANDS: 'celestial fists' } }))
  assert.equal(pickOf(s, 'HANDS'), 'Celestial Fists')
  assert.equal(pickOf(s, 'PRIMARY'), undefined)
  assert.equal(pickOf(s, 'SECONDARY'), undefined)
  assert.equal(cellOf(s, 'PRIMARY')?.swingsFromHands?.row.name, 'Celestial Fists (Hands)')
  assert.equal(cellOf(s, 'HANDS')?.locked, true)
  // A stronger weapon still wins its hand under the lock.
  const strong = buildBisSheet(opts([FISTS, GLOVES, STRONG, weak('Weak Fist')], { locked: { HANDS: 'celestial fists' } }))
  assert.equal(pickOf(strong, 'PRIMARY'), 'Strong Fist')
  assert.equal(cellOf(strong, 'SECONDARY')?.swingsFromHands?.row.name, 'Celestial Fists (Hands)')
})

test('THE WORN COMPARE: a weapon for a bare hand is weighed against the fists worn in Hands', () => {
  const o = opts([FISTS, GLOVES, STRONG, weak('Weak Fist')])
  const s = buildBisSheet(o)
  const worn = new Map<PlanSlotId, GearRow>([['HANDS', FISTS]])
  const ask = { cells: s.cells, wornIn: (c: PlanSlotId) => worn.get(c), opts: o }
  assert.equal(wornUpgrade(weak('Weak Fist'), ask), undefined, 'a lower ratio than the fists is no upgrade in a hand they swing in')
  const up = wornUpgrade(STRONG, ask)
  assert.equal(up?.worn, 'Celestial Fists (Hands)')
  // With gloves in Hands the bare hand is nothing, and the weak fist is an upgrade there.
  const gloved = { ...ask, wornIn: (c: PlanSlotId) => (c === 'HANDS' ? GLOVES : undefined) }
  assert.equal(wornUpgrade(weak('Weak Fist'), gloved)?.worn, undefined)
  assert.ok(wornUpgrade(weak('Weak Fist'), gloved) !== undefined)
})

test('THE MIRROR: gloves in place of the worn fists take their swing out of the bare hands, so they are no upgrade there', () => {
  const o = opts([FISTS, GLOVES, STRONG, weak('Weak Fist')])
  const s = buildBisSheet(o)
  const bare = { cells: s.cells, wornIn: (c: PlanSlotId) => (c === 'HANDS' ? FISTS : undefined), opts: o }
  assert.equal(wornUpgrade(GLOVES, bare), undefined, 'more STR does not pay for both hands losing their weapon')
  // Both hands hold a weapon: the fists swing nowhere, and the gloves' STR is a plain upgrade.
  const full = new Map<PlanSlotId, GearRow>([['HANDS', FISTS], ['PRIMARY', STRONG], ['SECONDARY', weak('Weak Fist')]])
  const held = { ...bare, wornIn: (c: PlanSlotId) => full.get(c) }
  assert.equal(wornUpgrade(GLOVES, held)?.cell, 'HANDS')
  assert.equal(wornUpgrade(GLOVES, held)?.worn, 'Celestial Fists')
})

// ---- what the cards and the hovers read (owner, 2026-12-28: "hover here doesn't seem to realize and compare against the celesital fist gloves") ----

test('an empty hand carries the swing the sheet counted: its ratio in that hand, its score, and the cards add up to the total', () => {
  const o = opts([FISTS, GLOVES, weak('Weak Fist')])
  const s = buildBisSheet(o)
  const [main, off, hands] = [cellOf(s, 'PRIMARY'), cellOf(s, 'SECONDARY'), cellOf(s, 'HANDS')]
  const ratioIn = (cell: PlanSlotId): number | undefined => (cellOf(s, cell)?.swingsFromHands?.reasons ?? []).find((t) => t.chip === 'RATIO_1H')?.value
  const row = main?.swingsFromHands?.row
  assert.ok(row !== undefined)
  assert.equal(ratioIn('PRIMARY'), cellValues(row, { model: o.model, slot: 'PRIMARY', classes: MONK }).RATIO_1H)
  assert.ok((ratioIn('PRIMARY') ?? 0) > 22 / 26 && (ratioIn('SECONDARY') ?? 1) < 22 / 26, 'the main hand with its bonus, the off hand weighted')
  assert.ok((main?.swingsFromHands?.damageFirst ?? 0) > 0)
  assert.ok(!hands?.pick?.reasons.some((t) => t.chip === 'RATIO_1H'), 'HANDS counts its stats alone: the ratio is in the hands')
  const cards = s.cells.reduce((sum, c) => sum + (c.pick?.score ?? c.swingsFromHands?.score ?? 0), 0)
  assert.ok(Math.abs(cards - s.total) < 0.01, `${String(cards)} on the cards, ${String(s.total)} in total`)
  assert.equal(off?.swingsFromHands?.row.stats.STR, undefined)
})

test("the hover's best side in an empty hand is the fists' ratio, in both hands and against a weapon that is worn", () => {
  const o = opts([FISTS, GLOVES, weak('Weak Fist')])
  const s = buildBisSheet(o)
  for (const slot of ['PRIMARY', 'SECONDARY'] as const) {
    const pick = shownPick(cellOf(s, slot)!)
    assert.equal(pick?.row.name, 'Celestial Fists (Hands)')
    const ctx = { model: o.model, slot, classes: MONK }
    const [r] = compareRows(cellValues(pick!.row, ctx), cellValues(weak('Weak Fist'), ctx), o.setup, { ratioShown: () => true, best: pick!.row, worn: weak('Weak Fist') })
    assert.equal(r.ahead, 'best', slot)
    assert.match(r.best, /^[\d.]+ \(own 0\.85\)$/)
  }
  // A card with an item shows the item.
  assert.equal(shownPick(cellOf(s, 'HANDS')!)?.row.name, 'Celestial Fists')
})

test('the HANDS card says the weapon numbers of the fists, and nothing for gloves', () => {
  assert.equal(handsWeaponText(FISTS), 'Swings in an empty hand: DMG 22, delay 26, ratio 0.85')
  assert.equal(handsWeaponText(GLOVES), undefined)
})

test('the fists moved to an Any slot swing no more: the total loses what the two hands gave', () => {
  const plan = planBisSheet(opts([FISTS, GLOVES, weak('Weak Fist')]))
  const chosen = readBisSheet(plan)
  assert.equal(pickOf(chosen, 'ANY1'), 'Gloves')
  const placed = Object.fromEntries(chosen.cells.filter((c) => c.cell !== 'AMMO').map((c) => [c.cell, c.pick?.row.key ?? null]))
  const moved = readBisSheet(plan, { ...placed, HANDS: 'gloves', ANY1: 'celestial fists' })
  const swung = (cellOf(chosen, 'PRIMARY')?.swingsFromHands?.score ?? 0) + (cellOf(chosen, 'SECONDARY')?.swingsFromHands?.score ?? 0)
  assert.equal(cellOf(moved, 'PRIMARY')?.swingsFromHands, undefined)
  assert.ok(swung > 0)
  assert.ok(Math.abs((moved.arranged?.delta ?? 0) + swung) < 0.01, String(moved.arranged?.delta))
})

test('Ambidexterity rank 2 counts for the fists in the off hand too', () => {
  const at = (ambidexterity: number): number => {
    const o = opts([FISTS, GLOVES, weak('Weak Fist')])
    const s = buildBisSheet({ ...o, model: { ...o.model, melee: { ...o.model.melee, ambidexterity } } })
    return cellOf(s, 'SECONDARY')?.swingsFromHands?.reasons.find((t) => t.chip === 'RATIO_1H')?.ratio?.bonus ?? -1
  }
  assert.equal(at(1), 0)
  assert.ok(at(2) > 0)
})

// A bow is ranked with the arrow it fires (src/shared/planner/bisArrows.ts, bisSheet.ts `armed`), on the committed item
// data. Malkil, 2026-12-27: *"When looking at bows for BiS, take into account what the combined damage between the bow and
// BiS arrow is. For example, Windstriker +10 had 90 damage and 60 delay. Wind Saber +10 has 26 damage and 22 delay. By
// themselves, Windstriker's 1.5 ratio would beat Wind Saber's 1.182 ratio. However, when you take into account Blessed
// Guardian Arrows +10, which have a damage of 22 and cold damage of 4 (for simplicity's sake, we'll call that a damage of
// 24) that brings the Windstriker +10 to 114 damage / 60 delay (1.9 ratio) and Wind Saber +10 to 50 damage / 22 delay
// (2.273 ratio)."*

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraHides } from '../src/renderer/src/features/planner/plannerData'
import { bowText } from '../src/renderer/src/features/gear/bisBowText'
import type { ClassAbbr } from '../src/shared/classCombo'
import { upgradeStateForTier } from '../src/shared/itemUpgrade'
import { arrowRank, arrowShare, bestArrow, isArrow, isBow } from '../src/shared/planner/bisArrows'
import { buildBisSheet, cellScore, damageFirst, planBisSheet, sheetArrow, type BisCell, type BisOptions } from '../src/shared/planner/bisSheet'
import type { GearRow } from '../src/shared/planner/gear'
import { gearEffectiveDamage, gearRatio, scaleGearRow } from '../src/shared/planner/gearScale'
import { roleValue } from '../src/shared/planner/roleWeights'
import { uniformBoard, type TierSetup } from '../src/shared/planner/tierChips'
import { defaultBoard } from '../src/shared/planner/tierDefaults'
import { buildTierModel, cellValues, tierScore, withArrow } from '../src/shared/planner/tierWeights'
import type { PlanSlotId } from '../src/shared/planner/types'

const ROWS = buildGearIndex(itemsJson as unknown as ItemDbFile).rows.filter((r) => !eraHides(r, true))
const at = (tier: number): GearRow[] => ROWS.map((r) => scaleGearRow(r, upgradeStateForTier(tier)))
const TEN = at(10)
const named = (name: string, rows: readonly GearRow[] = TEN): GearRow => {
  const row = rows.find((r) => r.name === name)
  assert.ok(row !== undefined, name)
  return row
}
const setupFor = (classes: ClassAbbr[]): TierSetup => ({ board: defaultBoard('classes', classes), step: 4, split: false, caps: {} })
function options(classes: ClassAbbr[], extra: Partial<BisOptions> = {}): BisOptions {
  return { rows: TEN, setup: setupFor(classes), model: buildTierModel(ROWS, classes, 55), classes, ...extra }
}
const cellOf = (opts: BisOptions, cell: PlanSlotId): BisCell => {
  const c = buildBisSheet(opts).cells.find((x) => x.cell === cell)
  assert.ok(c !== undefined)
  return c
}

test("Malkil's four figures on the real items at +10: 1.5 and 1.182 alone, 1.9 and 2.273 with the arrow, and Wind Saber wins", () => {
  const [striker, saber, arrows] = [named('Windstriker'), named('Wind Saber'), named('Blessed Guardian Arrows')]
  assert.deepEqual([striker.stats.DMG, striker.stats.DELAY], [90, 60])
  assert.deepEqual([saber.stats.DMG, saber.stats.DELAY], [26, 22])
  assert.deepEqual([arrows.stats.DMG, arrows.elementalDmg, arrowRank(arrows)], [22, 4, 24])
  assert.equal(gearRatio(striker.stats)?.toFixed(3), '1.500')
  assert.equal(gearRatio(saber.stats)?.toFixed(3), '1.182')
  const model = withArrow(buildTierModel(ROWS, ['RNG'], 55), arrowShare(arrows))
  assert.equal(model.valuesOf(striker).RATIO_RANGED?.toFixed(3), '1.900')
  assert.equal(model.valuesOf(saber).RATIO_RANGED?.toFixed(3), '2.273')
  for (const classes of [['RNG'], ['RNG', 'WIZ', 'MAG'], ['RNG', 'WAR', 'MNK']] as ClassAbbr[][]) {
    const range = cellOf(options(classes), 'RANGE')
    assert.deepEqual([range.pick?.row.name, range.pick?.damageFirst], ['Wind Saber', 2.27], classes.join('/'))
    assert.equal(range.runnersUp.find((r) => r.row.name === 'Windstriker')?.damageFirst, 1.9)
  }
})

test('the RANGE card words the bow on its own and with the arrow, by name', () => {
  const arrow = arrowShare(named('Blessed Guardian Arrows'))
  assert.deepEqual(bowText(named('Wind Saber'), arrow), { own: 'Bow alone: DMG 26, delay 22, ratio 1.18', ownRatio: '1.18', joined: 'With Blessed Guardian Arrows: ratio 2.27' })
  assert.equal(bowText(named('Windstriker'), undefined)?.joined, 'No arrow to count with it.')
  assert.equal(bowText(named('Shissar Fangs'), arrow), undefined)
})

test('a thrown weapon fires no arrow: Shissar Fangs keeps its own ratio', () => {
  const plan = planBisSheet(options(['RNG', 'WIZ', 'MAG']))
  const fangs = named('Shissar Fangs')
  assert.ok(plan.opts.model.arrow !== undefined)
  assert.equal(damageFirst(fangs, 'RANGE', plan.opts), 1.47)
  assert.equal(cellValues(fangs, { model: plan.opts.model, slot: 'RANGE' }).RATIO_RANGED, gearRatio(fangs.stats))
})

test('the arrow is the one the sheet puts in Ammo: Exclude, the classes and Owned only each change the ratio', () => {
  const ratioWith = (extra: Partial<BisOptions>, classes: ClassAbbr[] = ['RNG']): [string | undefined, number] => {
    const opts = options(classes, extra)
    const plan = planBisSheet(opts)
    const ammo = cellOf(opts, 'AMMO')
    if (ammo.pick !== undefined) assert.equal(ammo.pick.row.name, plan.opts.model.arrow?.name, 'the Ammo card names the arrow the bow counted')
    return [plan.opts.model.arrow?.name, damageFirst(named('Wind Saber'), 'RANGE', plan.opts)]
  }
  assert.equal(ratioWith({})[1], 2.27)
  const best = ['Blessed Champion Arrows', 'Blessed Guardian Arrows', 'Shardwing Arrow'].map((n) => named(n).key)
  const [name, ratio] = ratioWith({ excluded: new Set(best) })
  assert.ok(name !== undefined && !best.includes(name.toLowerCase()) && ratio < 2.27, `${String(name)} ${String(ratio)}`)
  const owned = new Map([[named('Wind Saber').key, 1], [named('Gloomwater Arrow').key, 1]])
  assert.deepEqual(ratioWith({ owned }), ['Gloomwater Arrow', 2.09], '(26 + 20) / 22')
  assert.deepEqual(ratioWith({ owned: new Map([[named('Wind Saber').key, 1]]) }), [undefined, 1.18], 'no arrow owned: the bow alone')
  assert.equal(planBisSheet(options(['WIZ'])).opts.model.arrow, undefined, 'a wizard fires none')
})

test('Owned only with one copy of the arrow: no Any slot takes it from the bow, and one locked elsewhere is not counted', () => {
  const [saber, arrow] = [named('Wind Saber'), { ...named('Gloomwater Arrow'), stats: { DMG: 20, HP: 500 } }]
  const rows = [saber, arrow]
  const owned = new Map(rows.map((r) => [r.key, 1]))
  const opts = options(['RNG'], { rows, owned })
  const sheet = buildBisSheet(opts)
  const holds = (cell: PlanSlotId): string | undefined => sheet.cells.find((c) => c.cell === cell)?.pick?.row.name
  assert.deepEqual([holds('RANGE'), holds('AMMO'), holds('ANY1'), holds('ANY2')], ['Wind Saber', 'Gloomwater Arrow', undefined, undefined])
  const locked = { ...opts, locked: { ANY1: arrow.key } }
  const plan = planBisSheet(locked)
  assert.equal(plan.opts.model.arrow, undefined)
  const read = buildBisSheet(locked)
  assert.equal(read.cells.find((c) => c.cell === 'RANGE')?.pick?.damageFirst, 1.18)
  assert.equal(read.cells.find((c) => c.cell === 'AMMO')?.pick, undefined)
})

test("the card, the hover's worn bow, the Gear tab's BEST and EFF DMG and the Plan read one bow ratio", () => {
  const classes: ClassAbbr[] = ['RNG', 'WIZ', 'MAG']
  const opts = options(classes)
  const plan = planBisSheet(opts)
  const range = cellOf(opts, 'RANGE')
  // worn: Windstriker, scored in the sheet's cell with the sheet's model, as BisCompare does
  const worn = cellScore(named('Windstriker'), 'RANGE', range, plan.opts)
  assert.equal(worn.terms.find((t) => t.chip === 'RATIO_RANGED')?.value.toFixed(2), '1.90')
  assert.equal(range.runnersUp.find((r) => r.row.name === 'Windstriker')?.score, worn.score)
  // Gear: the sheet's own arrow at the slider's tier (`useTierScoring`)
  const gearArrow = sheetArrow({ rows: TEN.filter(isArrow), classes })
  assert.deepEqual(gearArrow, plan.opts.model.arrow)
  const setup: TierSetup = { board: { ...uniformBoard('Off'), RATIO_RANGED: 'C' }, step: 4, split: false, caps: {} }
  const model = withArrow(opts.model, gearArrow)
  const [saber, striker] = [named('Wind Saber'), named('Windstriker')]
  assert.ok(tierScore(saber, { model, setup }) > tierScore(striker, { model, setup }))
  const eff = (r: GearRow): number => gearEffectiveDamage({ DMG: r.stats.DMG, DELAY: r.stats.DELAY }, { tier: { model, setup } }, r.skill) ?? 0
  assert.ok(eff(saber) > eff(striker))
  // Plan: base stats, base arrow
  const arrow = bestArrow(ROWS, classes)
  const value = (r: GearRow, a = arrow): number => roleValue({ DMG: r.stats.DMG, DELAY: r.stats.DELAY }, 'range', { classes, slot: 'RANGE', skill: r.skill, arrow: a })
  const [saber0, striker0] = [named('Wind Saber', ROWS), named('Windstriker', ROWS)]
  assert.ok(value(saber0) > value(striker0))
  assert.equal(value(named('Shissar Fangs', ROWS)), value(named('Shissar Fangs', ROWS), { name: 'x', damage: 0 }))
})

test('an arrow never costs a bow its slot, and a thrown weapon scores as it did: the ranged unit is measured without it', () => {
  // Ranged ratio in A: bows compete with stat items by points. Before the arrow counted this board took Drolvarg Warbow
  // (369.4) over Hate Crystal (348); with the unit measured over bows and arrows the crystal won and Ammo went empty.
  const opts = options(['RNG', 'WIZ', 'MAG'])
  const setup: TierSetup = { ...opts.setup, board: { ...opts.setup.board, RATIO_RANGED: 'A' } }
  const range = cellOf({ ...opts, setup }, 'RANGE')
  assert.ok(range.pick !== undefined && isBow(range.pick.row), range.pick?.row.name)
  assert.ok(cellOf({ ...opts, setup }, 'AMMO').pick !== undefined, 'and its arrow is in Ammo')
  const noArrow = buildBisSheet({ ...opts, setup, rows: TEN.filter((r) => !isArrow(r)) }).cells.find((c) => c.cell === 'RANGE')
  // Which item wins with no arrow is a near tie that moves with the wiki (the warbow until 2026-12-27, then the crystal), so
  // only the law is held: counting the arrow raises the slot's best, and the best bow's own points.
  assert.ok(noArrow?.pick !== undefined && range.pick.score > noArrow.pick.score)
  const bowAlone = [noArrow.pick, ...noArrow.runnersUp].find((r) => r.row.name === range.pick?.row.name)
  assert.ok(range.pick.score > (bowAlone?.score ?? 0), range.pick.row.name)
  // The unit is the bows' and thrown weapons' own, whether the classes can fire an arrow or not.
  const bare = buildTierModel(ROWS.filter((r) => !isArrow(r)), ['RNG', 'WIZ', 'MAG'], 55)
  assert.equal(bare.arrow, undefined)
  assert.equal(opts.model.units.RATIO_RANGED, bare.units.RATIO_RANGED)
  const points = (row: GearRow, model: BisOptions['model']): number => tierScore(row, { model, setup, slot: 'RANGE' })
  for (const name of ['Shissar Fangs', 'Shuriken of the Tranquil']) assert.equal(points(named(name), opts.model), points(named(name), bare), name)
  for (const row of TEN.filter((r) => r.slots.includes('RANGE') && isBow(r))) assert.ok(points(row, opts.model) >= points(row, bare), row.name)
})

test("the Gear tab's arrow follows the sheet's choices: deity, Exclude and Owned only", () => {
  const classes: ClassAbbr[] = ['RNG']
  const rows = TEN.filter(isArrow)
  assert.equal(sheetArrow({ rows, classes })?.name, 'Blessed Champion Arrows')
  assert.equal(sheetArrow({ rows, classes, excluded: new Set([named('Blessed Champion Arrows').key]) })?.name, 'Blessed Guardian Arrows')
  assert.equal(sheetArrow({ rows, classes, owned: new Map([[named('Gloomwater Arrow').key, 1]]) })?.name, 'Gloomwater Arrow')
  // Champion is Tunare's and Guardian is Karana's: a follower of anyone else fires neither.
  for (const [deity, name] of [['TUNARE', 'Blessed Champion Arrows'], ['KARANA', 'Blessed Guardian Arrows'], ['BRELL SERILIS', 'Shardwing Arrow']]) {
    assert.equal(sheetArrow({ rows, classes, deity })?.name, name, deity)
    assert.equal(bestArrow(rows, classes, { deity })?.name, name, `the Plan tab, ${deity}`)
  }
})

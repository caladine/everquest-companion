// The healing meter without its procs (owner, 2026-12-22, W4 of the competitor scan; shared/healProcs.ts,
// requirements/healing-meter.md). The model is the engine's own shape for a real log: the shadow knight
// of tests/fixtures/w2-xeneker-death.log, whose Vampiric Embrace heals are procs
// (engine/crates/fold/tests/heal_procs.rs folds that log and pins the split itself).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { healProcCount, healingShown, isProcLane, withHealingShown } from '../src/shared/healProcs'
import { healPanel, healerTitle, laneKey, laneOriginTag, spellTitle } from '../src/renderer/src/features/combat/healRows'
import type { HealSourceView, HealSpellView, HealingView } from '../src/shared/combat'

function lane(name: string, over: Partial<HealSpellView> = {}): HealSpellView {
  return { name, total: 0, pct: 0, count: 0, crits: 0, max: 0, overheal: 0, fullOverheal: 0, classification: 'restored', ...over }
}

function healer(id: string, over: Partial<HealSourceView> = {}): HealSourceView {
  return {
    id,
    name: id,
    kind: 'you',
    total: 0,
    absorbedTotal: 0,
    hps: 0,
    pct: 0,
    count: 0,
    unstatedCount: 0,
    crits: 0,
    critPct: 0,
    max: 0,
    overheal: 0,
    overhealPct: 0,
    fullOverheal: 0,
    spells: [],
    ...over
  }
}

/** Your row: Siphon Life and Vampiric Curse cast, Vampiric Embrace's proc heals beside them. */
const YOU = healer('you', {
  name: 'You',
  total: 6000,
  hps: 100,
  pct: 100,
  count: 126,
  max: 153,
  min: 4,
  overheal: 400,
  overhealPct: 6.25,
  spells: [
    lane('Siphon Life', { total: 4000, pct: 100, count: 28, max: 153, min: 39 }),
    lane('Vampiric Curse', { total: 1500, pct: 37.5, count: 73, max: 42, min: 21 }),
    lane('Vampiric Embrace', { total: 500, pct: 12.5, count: 25, max: 29, min: 4, overheal: 400, origin: 'proc' })
  ],
  withoutProcs: { total: 5500, count: 101, crits: 0, critPct: 0, max: 153, min: 21, overheal: 0, overhealPct: 0, fullOverheal: 0 }
})

/** A cleric who out-heals your casts but not your casts plus procs. */
const CLERIC = healer('heal:vebn', { name: 'Vebn', kind: 'other', total: 5800, hps: 96.7, pct: 96.7, count: 6, max: 1200, min: 800 })

/** A row of nothing but procs: leaves the meter with procs off. */
const PROCS_ONLY = healer('heal:mercy', {
  name: 'Mercy',
  kind: 'other',
  total: 90,
  hps: 1.5,
  pct: 1.5,
  count: 3,
  spells: [lane('Blood Draw Strike', { total: 90, pct: 100, count: 3, origin: 'proc' })],
  withoutProcs: { total: 0, count: 0, crits: 0, critPct: 0, max: 0, overheal: 0, overhealPct: 0, fullOverheal: 0 }
})

const MODEL: HealingView = {
  healers: [YOU, CLERIC, PROCS_ONLY],
  total: 11890,
  hps: 198.2,
  restoredTotal: 11890,
  absorbedTotal: 0,
  overheal: 400,
  enemyHealers: [],
  enemyTotal: 0,
  mitigation: { runeTotal: 0, runeCount: 0, runeMax: 0, absorbedSwings: 0, absorbedDamageShields: 0 }
}

test('the chip counts the proc heal lines', () => {
  assert.equal(healProcCount(MODEL), 28)
  assert.equal(healProcCount(undefined), 0)
})

test('with procs shown, or with none to hide, the model comes back by reference', () => {
  assert.equal(healingShown(MODEL, true), MODEL)
  const castOnly = { ...MODEL, healers: [CLERIC] }
  assert.equal(healingShown(castOnly, false), castOnly)
  const seg = { id: 's', healing: MODEL }
  assert.equal(withHealingShown(seg, true), seg)
})

test('procs off: each row stands on its cast heals, re-ranked, and a procs-only row leaves', () => {
  const shown = healingShown(MODEL, false)
  assert.ok(shown)
  assert.deepEqual(shown.healers.map((h) => h.id), ['heal:vebn', 'you'])
  const you = shown.healers.find((h) => h.id === 'you')
  assert.ok(you)
  assert.equal(you.total, 5500)
  assert.equal(you.count, 101)
  assert.equal(you.min, 21)
  assert.equal(you.overheal, 0)
  assert.equal(you.withoutProcs, undefined)
  assert.ok(Math.abs(you.hps - (100 * 5500) / 6000) < 1e-9)
  assert.deepEqual(you.spells.map((s) => s.name), ['Siphon Life', 'Vampiric Curse'])
  assert.equal(you.spells.some(isProcLane), false)
  // the top row fills the rail again, and the headline is the rows' own sum
  assert.equal(shown.healers[0].pct, 100)
  assert.equal(shown.total, 5800 + 5500)
  assert.equal(shown.restoredTotal, 11300)
  assert.equal(shown.overheal, 0)
  assert.ok(Math.abs(shown.hps - (198.2 * 11300) / 11890) < 1e-9)
})

test('procs on: the proc lane is labelled, keyed apart from a cast lane of the same name, and the row says how much is procs', () => {
  const proc = lane('Lifetap', { origin: 'proc', total: 60, count: 1, max: 60 })
  const cast = lane('Lifetap', { total: 500, count: 1, max: 500 })
  assert.equal(laneOriginTag(proc), 'proc')
  assert.equal(laneOriginTag(cast), null)
  assert.notEqual(laneKey(proc), laneKey(cast))
  assert.match(spellTitle(proc), /^Lifetap \(proc\)/)
  assert.match(spellTitle(proc), /no cast of yours explains it/)
  assert.doesNotMatch(spellTitle(cast), /proc/)
  assert.match(healerTitle(YOU), /incl\. 25 procs \(500\)/)
  const panel = healPanel(healingShown(MODEL, true), 'you')
  assert.equal(panel.level, 2)
  if (panel.level === 2) assert.equal(panel.rows.filter(isProcLane).length, 1)
})

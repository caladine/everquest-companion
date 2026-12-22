// The healing meter without its procs and clicks (owner, 2026-12-22, W4 of the competitor scan; shared/healProcs.ts,
// requirements/healing-meter.md). The model is the engine's own shape for a real log: the shadow knight
// of tests/fixtures/w2-xeneker-death.log, whose Vampiric Embrace heals are procs
// (engine/crates/fold/tests/heal_procs.rs folds that log and pins the split itself).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CASTS_ONLY, healClickCount, healProcCount, healingShown, isClickLane, isProcLane, overlayHealShown, withHealingShown, type HealShown } from '../src/shared/healProcs'
import { applyHealMeterKnobs } from '../src/main/storeSkyQuestsKnob'
import type { OverlayConfig } from '../src/shared/types'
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

const ALL: HealShown = { procs: true, clicks: true }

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
  assert.equal(healingShown(MODEL, ALL), MODEL)
  const castOnly = { ...MODEL, healers: [CLERIC] }
  assert.equal(healingShown(castOnly, CASTS_ONLY), castOnly)
  const seg = { id: 's', healing: MODEL }
  assert.equal(withHealingShown(seg, ALL), seg)
})

test('procs off: each row stands on its cast heals, re-ranked, and a procs-only row leaves', () => {
  const shown = healingShown(MODEL, CASTS_ONLY)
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
  const panel = healPanel(healingShown(MODEL, ALL), 'you')
  assert.equal(panel.level, 2)
  if (panel.level === 2) assert.equal(panel.rows.filter(isProcLane).length, 1)
})

// Clicky heals, their own category (owner, 2026-12-22: "Can we track as clicky?"). A row with a cast, a click and a
// proc lane, as the engine states it (engine/crates/fold/tests/heal_procs.rs pins the same three figures).
const MIXED = healer('you', {
  name: 'You',
  total: 760,
  hps: 76,
  pct: 100,
  count: 3,
  max: 500,
  min: 60,
  overheal: 80,
  spells: [
    lane('Superior Healing', { total: 500, pct: 100, count: 1, max: 500, min: 500 }),
    lane('Healing', { total: 200, pct: 40, count: 1, max: 200, min: 200, overheal: 50, origin: 'click' }),
    lane('Lifetap Strike', { total: 60, pct: 12, count: 1, max: 60, min: 60, overheal: 30, origin: 'proc' })
  ],
  withoutProcs: { total: 700, count: 2, crits: 0, critPct: 0, max: 500, min: 200, overheal: 50, overhealPct: 0, fullOverheal: 0 },
  withoutClicks: { total: 560, count: 2, crits: 0, critPct: 0, max: 500, min: 60, overheal: 30, overhealPct: 0, fullOverheal: 0 },
  castsOnly: { total: 500, count: 1, crits: 0, critPct: 0, max: 500, min: 500, overheal: 0, overhealPct: 0, fullOverheal: 0 }
})
const MIXED_MODEL: HealingView = { ...MODEL, healers: [MIXED], total: 760, hps: 76, restoredTotal: 760, overheal: 80 }

test('the + Clicks chip counts the click heal lines, apart from the procs', () => {
  assert.equal(healClickCount(MIXED_MODEL), 1)
  assert.equal(healProcCount(MIXED_MODEL), 1)
  assert.equal(healClickCount(MODEL), 0, 'a view with no click states no withoutClicks')
})

test('each mix of the two chips stands the row on the engine\'s own figure', () => {
  const row = (shown: HealShown): HealSourceView => {
    const h = healingShown(MIXED_MODEL, shown)?.healers[0]
    assert.ok(h)
    return h
  }
  const casts = row(CASTS_ONLY)
  assert.deepEqual([casts.total, casts.count, casts.min, casts.overheal], [500, 1, 500, 0])
  assert.deepEqual(casts.spells.map((s) => s.name), ['Superior Healing'])
  assert.equal(casts.withoutProcs, undefined)
  assert.equal(casts.withoutClicks, undefined)
  const clicks = row({ procs: false, clicks: true })
  assert.deepEqual([clicks.total, clicks.count, clicks.min], [700, 2, 200])
  assert.deepEqual(clicks.spells.map((s) => s.name), ['Superior Healing', 'Healing'])
  assert.ok(clicks.spells.some(isClickLane))
  // the hover's "incl. N clicks" reads against the row as shown: casts alone are the row without its clicks
  assert.equal(clicks.withoutClicks?.total, 500)
  assert.match(healerTitle(clicks), /incl\. 1 clicks \(200\)/)
  assert.doesNotMatch(healerTitle(clicks), /procs/)
  const procs = row({ procs: true, clicks: false })
  assert.deepEqual([procs.total, procs.count, procs.min], [560, 2, 60])
  assert.equal(procs.withoutProcs?.total, 500)
  assert.match(healerTitle(procs), /incl\. 1 procs \(60\)/)
  assert.equal(healingShown(MIXED_MODEL, ALL), MIXED_MODEL, 'both on: by reference')
  assert.match(healerTitle(MIXED), /incl\. 1 procs \(60\) · incl\. 1 clicks \(200\)/)
})

test('a click lane says what a click is and which chip counts it', () => {
  const click = lane('Healing', { origin: 'click', total: 200, count: 1, max: 200 })
  assert.equal(laneOriginTag(click), 'click')
  assert.match(spellTitle(click), /^Healing \(click\)/)
  assert.match(spellTitle(click), /\+ Clicks/)
})

// The heal overlay's own chips (owner, 2026-12-22: "I suppose?"): kept in its saved config, the Combat tab's choice
// until pressed.
test('the heal overlay counts in what it pressed, and the Combat tab\'s choice where it has not', () => {
  const tab: HealShown = { procs: true, clicks: false }
  assert.deepEqual(overlayHealShown(null, tab), tab, 'a window not read yet follows the tab')
  assert.deepEqual(overlayHealShown({}, tab), tab, 'nothing pressed: the tab')
  assert.deepEqual(overlayHealShown({ healProcs: false }, tab), { procs: false, clicks: false })
  assert.deepEqual(overlayHealShown({ healClicks: true }, tab), { procs: true, clicks: true })
})

test('the two chips are kept on the heal overlays only, and only as real booleans', () => {
  const base: OverlayConfig = { open: true, locked: false, bgAlpha: 0.72, drill: null }
  const fight = { ...base, healProcs: true, healClicks: false }
  applyHealMeterKnobs('heal-fight', fight)
  assert.deepEqual([fight.healProcs, fight.healClicks], [true, false])
  const overall = { ...base, healClicks: true }
  applyHealMeterKnobs('heal-overall', overall)
  assert.equal(overall.healClicks, true)
  assert.equal('healProcs' in overall, false, 'never pressed stays absent: the tab\'s choice')
  const junk = { ...base, healProcs: 'yes' as unknown as boolean }
  applyHealMeterKnobs('heal-fight', junk)
  assert.equal('healProcs' in junk, false)
  const stray = { ...base, healProcs: true, healClicks: true }
  applyHealMeterKnobs('fight', stray)
  assert.equal('healProcs' in stray || 'healClicks' in stray, false, 'the damage meter does not keep them')
})

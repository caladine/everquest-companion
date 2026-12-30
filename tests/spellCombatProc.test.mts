// A SHORT WEAPON PROC BUFF IN THE SUGGESTED COMBAT SET (src/shared/spellCombatProc.ts; fork #64).
// LeBigNasty, on a shaman: "it wasn't recommending spirit of the puma for combat".
//
// THE CLAIM UNDER TEST: the buff takes a free gem; in a full set it takes the lowest area damage spell's, never a
// DoT's or a role's; with no area spell the set does not move. What ends without a gem is named with why, and the
// player's own picks and exclusions win. Awaiting the owner's OK, not a ruling.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { fightsInMelee, placeProc, type ProcAt } from '../src/shared/spellCombatProc'
import type { SpellSetOverrides } from '../src/shared/spellSetOverrides'
import { suggestSpellSet, type SuggestQuery, type SuggestedGem } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const PUMA = 'Spirit of the Puma'
const AREA = 'Gale of Poison'

function combat(classes: ClassAbbr[], level: number, query: Partial<SuggestQuery> = {}): { gems: string[]; left: string[]; more: number } {
  const set = suggestSpellSet(REAL, classes, level, { kind: 'damage', ...query })
  return { gems: set.gems.map((g) => g.name), left: (set.left ?? []).map((r) => `${r.name}: ${r.reason ?? ''}`), more: set.more }
}

// ---- the rule on plain gems ---------------------------------------------------------------------

const gem = (name: string): SuggestedGem => ({ name, why: '' })
const at = (over: Partial<ProcAt> = {}): ProcAt => ({ procs: [], classes: ['SHM'], spells: REAL.spells, gemCount: 3, area: new Set(['AE1', 'AE2']), picked: (gems) => gems, ...over })
const place = (ranked: string[], procs: string[], over: Partial<ProcAt> = {}): { all: string[]; left: string[] } => {
  const out = placeProc(ranked.map(gem), at({ procs: procs.map(gem), ...over }))
  return { all: out.all.map((g) => g.name), left: out.left.map((r) => `${r.name}: ${r.reason ?? ''}`) }
}

test('a free gem is filled, at the end, and nothing is left out', () => {
  assert.deepEqual(place(['DD', 'AE1'], ['Proc']), { all: ['DD', 'AE1', 'Proc'], left: [] })
})

test('a full set: the lowest area spell in it gives its gem in place, and says so', () => {
  assert.deepEqual(place(['AE1', 'AE2', 'DoT'], ['Proc']), { all: ['AE1', 'Proc', 'DoT'], left: ['AE2: gave its gem to Proc'] })
  // An area spell past the last gem is not in the set, so there is none to take.
  assert.deepEqual(place(['DD', 'DoT', 'Slow', 'AE1'], ['Proc']), {
    all: ['DD', 'DoT', 'Slow', 'AE1'],
    left: ['Proc: no free gem, and no area damage spell to take one from']
  })
})

test('one gem at most: the newest line takes it, the other is named', () => {
  assert.deepEqual(place(['DD'], ['New', 'Old']), { all: ['DD', 'New'], left: ['Old: New is the weapon proc here'] })
})

test("the gem of an area spell the player put their own spell in is not taken", () => {
  const picked = (gems: SuggestedGem[]): SuggestedGem[] => gems.map((g) => (g.name === 'AE2' ? { ...gem('Mine'), pickedOver: 'AE2' } : g))
  assert.deepEqual(place(['AE1', 'AE2', 'DoT'], ['Proc'], { picked }).all, ['Proc', 'AE2', 'DoT'])
  assert.deepEqual(place(['DD', 'AE2', 'DoT'], ['Proc'], { picked }).all, ['DD', 'AE2', 'DoT'])
})

test('who fights in melee: a class with disciplines, or no pure caster among them', () => {
  for (const c of [['WAR'], ['SHM'], ['CLR'], ['DRU', 'SHM'], ['WAR', 'CLR', 'ENC']] as ClassAbbr[][]) assert.equal(fightsInMelee(c), true, c.join('/'))
  for (const c of [[], ['ENC'], ['WIZ', 'NEC', 'SHM'], ['DRU', 'MAG', 'ENC']] as ClassAbbr[][]) assert.equal(fightsInMelee(c), false, c.join('/'))
})

// ---- the real catalog ---------------------------------------------------------------------------

test('a shaman at 50: Spirit of the Puma has the area spell\'s gem, and no other gem moved', () => {
  const now = combat(['SHM'], 50)
  const without = combat(['SHM'], 50, { overrides: { excluded: { damage: ['spirit of the puma'] } } })
  assert.ok(without.gems.includes(AREA))
  assert.deepEqual(now.gems, without.gems.map((n) => (n === AREA ? PUMA : n)))
  assert.deepEqual(now.left, [`${AREA}: gave its gem to ${PUMA}`])
  assert.deepEqual(without.left, [])
  assert.equal(now.more, without.more)
})

test('casters only: left out with why, unless a group-mate it can be cast on melees', () => {
  const alone = combat(['WIZ', 'NEC', 'SHM'], 50)
  assert.ok(!alone.gems.includes(PUMA))
  assert.deepEqual(alone.left, [`${PUMA}: a weapon proc, and nobody here fights in melee`])
  const mate = combat(['WIZ', 'NEC', 'SHM'], 50, { party: [{ name: 'Tank', classes: ['WAR'] }] })
  assert.ok(mate.gems.includes(PUMA), mate.left.join())
})

test("the player's picks win: placed by hand, and the area spell put back in its gem", () => {
  const byHand: SpellSetOverrides = { damage: [{ out: 'blizzard blast', in: 'spirit of the puma' }] }
  const placed = combat(['WAR', 'SHM', 'MNK'], 50, { overrides: byHand })
  assert.equal(placed.gems.filter((n) => n === PUMA).length, 1)
  assert.ok(placed.gems.includes(AREA) && !placed.gems.includes('Blizzard Blast'))
  assert.deepEqual(placed.left, [])
  const back = combat(['SHM'], 50, { overrides: { damage: [{ out: 'spirit of the puma', in: 'gale of poison' }] } })
  assert.ok(back.gems.includes(AREA) && !back.gems.includes(PUMA))
  assert.deepEqual(back.left, [])
})

test('no other kind of set has a Combat left-out list', () => {
  for (const kind of ['buff', 'permanent', 'heal', 'pet'] as const) assert.equal(suggestSpellSet(REAL, ['SHM'], 50, { kind }).left, undefined, kind)
})

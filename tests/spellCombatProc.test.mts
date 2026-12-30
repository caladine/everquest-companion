// THE LAST GEMS OF THE SUGGESTED COMBAT SET (src/shared/spellCombatProc.ts): A SHORT WEAPON PROC BUFF (fork #64), THEN THE
// PET SUMMON, AND WHAT IS NAMED UNDER "LEFT OUT" (owner, 2026-12-30).
// LeBigNasty, on a shaman: "it wasn't recommending spirit of the puma for combat".
//
// THE CLAIM UNDER TEST: the buff takes a free gem; in a full set it takes the lowest one that may give (an area spell, a
// second nuke, a second cure), never a DoT's or a role's; with none the set does not move. The pet has a gem only when
// one is left after everything. The pet, the best cure of each kind, the proc buff and the best area spell are named with
// why when they have none, and the player's own picks and exclusions win.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { fightsInMelee, NO_POOL, placeLast, placeProc, type CombatPool, type ProcAt } from '../src/shared/spellCombatProc'
import type { SpellSetOverrides } from '../src/shared/spellSetOverrides'
import { liftedUnlocks } from '../src/shared/spellEra'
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
const at = (over: Partial<ProcAt> = {}): ProcAt => ({ procs: [], classes: ['SHM'], spells: REAL.spells, gemCount: 3, gives: new Set(['AE1', 'AE2', 'DD2']), area: 'AE1', picked: (gems) => gems, ...over })
const place = (ranked: string[], procs: string[], over: Partial<ProcAt> = {}): { all: string[]; left: string[] } => {
  const out = placeProc(ranked.map(gem), at({ procs: procs.map(gem), ...over }))
  return { all: out.all.map((g) => g.name), left: out.left.map((r) => `${r.name}: ${r.reason ?? ''}`) }
}

test('a free gem is filled, at the end, and nothing is left out', () => {
  assert.deepEqual(place(['DD', 'AE1'], ['Proc']), { all: ['DD', 'AE1', 'Proc'], left: [] })
})

test('a full set: the lowest gem that may give does, in place, and leads what did not fit; only the best area spell is named', () => {
  assert.deepEqual(place(['AE1', 'AE2', 'DoT', 'More'], ['Proc']), { all: ['AE1', 'Proc', 'DoT', 'AE2', 'More'], left: [] })
  assert.deepEqual(place(['AE1', 'DoT', 'DD2'], ['Proc']), { all: ['AE1', 'DoT', 'Proc', 'DD2'], left: [] })
  assert.deepEqual(place(['DD', 'AE1', 'DoT'], ['Proc']), { all: ['DD', 'Proc', 'DoT', 'AE1'], left: ['AE1: gave its gem to Proc'] })
  // One past the last gem is not in the set, so there is none to take.
  assert.deepEqual(place(['DD', 'DoT', 'Slow', 'AE1'], ['Proc']), {
    all: ['DD', 'DoT', 'Slow', 'AE1'],
    left: ['Proc: no free gem, and no spell that can spare one']
  })
})

test('one gem at most: the newest line takes it, the other is named', () => {
  assert.deepEqual(place(['DD'], ['New', 'Old']), { all: ['DD', 'New'], left: ['Old: New is the weapon proc here'] })
})

test("the gem of a spell the player put their own spell in is not taken", () => {
  const picked = (gems: SuggestedGem[]): SuggestedGem[] => gems.map((g) => (g.name === 'AE2' ? { ...gem('Mine'), pickedOver: 'AE2' } : g))
  assert.deepEqual(place(['AE1', 'AE2', 'DoT'], ['Proc'], { picked }).all, ['Proc', 'AE2', 'DoT', 'AE1'])
  assert.deepEqual(place(['DD', 'AE2', 'DoT'], ['Proc'], { picked }).all, ['DD', 'AE2', 'DoT'])
})

test('the pet comes after everything: a gem left over, or named; the cures with no gem are named', () => {
  const last = (ranked: string[], over: Partial<CombatPool> = {}): { all: string[]; left: string[] } => {
    const { procs: _p, gives: _g, area: _a, ...rest } = at()
    const cures = [{ ...gem('Antidote'), why: 'Cure poison' }, { ...gem('Purge'), why: 'Cure disease' }]
    const out = placeLast(ranked.map(gem), { ...NO_POOL, cures, pet: [gem('Wolf')], ...over }, rest)
    return { all: out.all.map((g) => g.name), left: out.left.map((r) => `${r.name}: ${r.reason ?? ''}`) }
  }
  assert.deepEqual(last(['DD', 'Antidote']), { all: ['DD', 'Antidote', 'Wolf'], left: [] })
  // The proc buff is before the pet.
  assert.deepEqual(last(['DD', 'Antidote'], { procs: [gem('Proc')] }).all, ['DD', 'Antidote', 'Proc', 'Wolf'])
  assert.deepEqual(last(['DD', 'Antidote', 'DoT', 'Purge']), {
    all: ['DD', 'Antidote', 'DoT', 'Purge', 'Wolf'],
    left: ['Wolf: summon it before the fight', 'Purge: cure disease: no free gem, swap it in when you need it']
  })
})

test('who fights in melee: a class with disciplines, or no pure caster among them', () => {
  for (const c of [['WAR'], ['SHM'], ['CLR'], ['DRU', 'SHM'], ['WAR', 'CLR', 'ENC']] as ClassAbbr[][]) assert.equal(fightsInMelee(c), true, c.join('/'))
  for (const c of [[], ['ENC'], ['WIZ', 'NEC', 'SHM'], ['DRU', 'MAG', 'ENC']] as ClassAbbr[][]) assert.equal(fightsInMelee(c), false, c.join('/'))
})

// ---- the real catalog ---------------------------------------------------------------------------

const CURE = (kind: string): string => `${kind}: no free gem, swap it in when you need it`

test('a shaman at 50: Spirit of the Puma has a gem beside the area spell, and no other gem moved', () => {
  const now = combat(['SHM'], 50)
  const without = combat(['SHM'], 50, { overrides: { excluded: { damage: ['spirit of the puma'] } } })
  assert.ok(now.gems.includes(AREA))
  assert.deepEqual(now.gems, without.gems.map((n) => (n === 'Abolish Disease' ? PUMA : n)))
  // The best cure of each kind, not every old rank.
  assert.deepEqual(now.left, ['Frenzied Spirit: summon it before the fight', `Abolish Disease: ${CURE('cure disease')}`, `Remove Curse: ${CURE('remove curse')}`])
  assert.deepEqual(without.left, now.left.filter((r) => !r.startsWith('Abolish')))
  assert.equal(now.more, without.more)
})

test("the owner's WAR/SHM/MNK: Puma and the best area spell both have a gem, the pet is left out; at 50 with higher spells too", () => {
  const kunark = liftedUnlocks(REAL)
  for (const [level, moteDown] of [[50, false], [50, true], [55, false], [55, true], [60, false], [60, true]] as const) {
    const s = suggestSpellSet(kunark, ['WAR', 'SHM', 'MNK'], level, { kind: 'damage', moteDown })
    const gems = s.gems.map((g) => g.name)
    const label = `${String(level)} ${String(moteDown)}: ${gems.join(', ')}`
    assert.equal(gems.length, 14, label)
    assert.ok(gems.includes(PUMA), label)
    assert.ok(gems.includes(level === 50 && !moteDown ? AREA : 'Torrent of Poison'), label)
    assert.ok(!s.gems.some((g) => g.why === 'Pet'), label)
    assert.equal(s.left?.[0].reason, 'summon it before the fight', label)
    // No DoT and no role gave a gem: each is there as it is with the proc buff excluded.
    const without = suggestSpellSet(kunark, ['WAR', 'SHM', 'MNK'], level, { kind: 'damage', moteDown, overrides: { excluded: { damage: ['spirit of the puma'] } } })
    const lost = without.gems.filter((g) => !gems.includes(g.name))
    assert.ok(lost.every((g) => /^DD #[2-9]|^AOE #[2-9]|^Cure disease|^Remove curse/.test(g.why)), lost.map((g) => g.why).join())
  }
})

test('a set with no second nuke or cure to give: the area spell gives its gem and is named', () => {
  const s = suggestSpellSet(liftedUnlocks(REAL), ['CLR', 'DRU', 'SHM'], 55, { kind: 'damage' })
  assert.ok(s.gems.some((g) => g.name === PUMA) && !s.gems.some((g) => g.why.startsWith('AOE')))
  assert.equal(s.left?.at(-1)?.reason, `gave its gem to ${PUMA}`)
})

test('one class at a low level has gems to spare: the pet has one and nothing is left out', () => {
  for (const [cls, level] of [['MAG', 8], ['NEC', 12], ['BST', 30], ['ENC', 50]] as const) {
    const s = suggestSpellSet(REAL, [cls], level, { kind: 'damage' })
    assert.equal(s.gems.at(-1)?.why, 'Pet', cls)
    assert.equal(s.left, undefined, cls)
  }
})

test('a short summon has a gem only after the pet and everything else, and is never one to summon before the fight', () => {
  const at = (cls: ClassAbbr, level: number): { gems: string[]; left: string[] } => {
    const s = suggestSpellSet(liftedUnlocks(REAL), [cls], level, { kind: 'damage' })
    return { gems: s.gems.map((g) => `${g.name}: ${g.why}`), left: (s.left ?? []).map((r) => `${r.name}: ${r.reason ?? ''}`) }
  }
  const NO_GEM = 'short summon, no free gem'
  // The Magician's last gem is the lasting pet's, so the short ones are named.
  assert.equal(at('MAG', 55).gems.at(-1), 'Vocarate: Water: Pet')
  assert.deepEqual(at('MAG', 55).left, [`Rage of Zomm: ${NO_GEM}`])
  assert.equal(at('MAG', 56).gems.at(-1), 'Vocarate: Water: Pet')
  assert.deepEqual(at('MAG', 56).left, [`Dyzil\`s Deafening Decoy: ${NO_GEM}`, `Rage of Zomm: ${NO_GEM}`])
  assert.deepEqual(at('WIZ', 60).left, [`Flaming Sword of Xuzl: ${NO_GEM}`])
  // A Cleric at 55 has gems to spare.
  assert.equal(at('CLR', 55).gems.at(-1), 'Unswerving Hammer: Short summon')
  assert.deepEqual(at('CLR', 55).left, [])
})

test('casters only: left out with why, unless a group-mate it can be cast on melees', () => {
  const alone = combat(['WIZ', 'NEC', 'SHM'], 50)
  assert.ok(!alone.gems.includes(PUMA))
  assert.equal(alone.left.at(-1), `${PUMA}: a weapon proc, and nobody here fights in melee`)
  const mate = combat(['WIZ', 'NEC', 'SHM'], 50, { party: [{ name: 'Tank', classes: ['WAR'] }] })
  assert.ok(mate.gems.includes(PUMA), mate.left.join())
})

test("the player's picks win: placed by hand, and the area spell put back in its gem", () => {
  const byHand: SpellSetOverrides = { damage: [{ out: 'blizzard blast', in: 'spirit of the puma' }, { out: 'abolish disease', in: 'frenzied spirit' }] }
  const placed = combat(['WAR', 'SHM', 'MNK'], 50, { overrides: byHand })
  assert.equal(placed.gems.filter((n) => n === PUMA).length, 1)
  assert.ok(placed.gems.includes(AREA) && !placed.gems.includes('Blizzard Blast'))
  // The pet the player put in is not named as left out.
  assert.ok(placed.gems.includes('Frenzied Spirit'))
  assert.deepEqual(placed.left, [`Abolish Disease: ${CURE('cure disease')}`, `Remove Curse: ${CURE('remove curse')}`].slice(1))
  const back = combat(['SHM'], 50, { overrides: { damage: [{ out: 'spirit of the puma', in: 'abolish disease' }] } })
  assert.ok(back.gems.includes('Abolish Disease') && !back.gems.includes(PUMA))
  assert.ok(!back.left.some((r) => r.startsWith('Abolish Disease')))
})

test('no other kind of set has a Combat left-out list', () => {
  for (const kind of ['buff', 'permanent', 'heal', 'pet'] as const) assert.equal(suggestSpellSet(REAL, ['SHM'], 50, { kind }).left, undefined, kind)
})

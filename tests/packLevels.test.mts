// tests/packLevels.test.mts — which kinds of mark each zone of the in-game maps shows (shared/packLevels.ts; owner, 2026-12-27:
// "defaults they can chose for all zones, ND they cn override settings per zone"): what wins, what is stored, what a bad store
// does, and that the files, the counts and "out of date" follow it.

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generatePack, safePackRequest } from '../src/main/maps/communityPack'
import { packStatus } from '../src/main/maps/packStatus'
import { PACK_LEVELS_KEY, clearPackLevel, clearPackLevels, loadPackKinds, loadPackLevels, packChoiceKey, resetPackChoices, savePackKind, savePackKindsAt, turnOffPackKind, undoPackMix } from '../src/renderer/src/features/maps/packChoices'
import { countsAt, packKey, packMarkers } from '../src/renderer/src/features/maps/packMarkers'
import { apartWords, packStale, placesList } from '../src/renderer/src/features/maps/packWords'
import { DEFAULT_KINDS, type MarkerKind, type PackRequest } from '../src/shared/mapMarkers'
import { NO_LEVELS, TOWNS, TOWN_ZONES, isOnAt, isTown, kindsAt, levelAbove, levelToQuiet, ownFor, ownWith, parseLevels, sameWanted, withOwn, type PackLevels, type PackWanted } from '../src/shared/packLevels'
import { zoneTypeOf } from '../src/shared/worldMap/net'
import { ZONES } from '../src/shared/zones'
import { BASE, SEAM, mob, sources, withGame } from './communityPackFixture.mjs'

const want = (levels: Partial<PackLevels>, kinds: readonly MarkerKind[] = DEFAULT_KINDS): PackWanted => ({ kinds, levels: { ...NO_LEVELS, ...levels } })

test('the towns are the World map\'s cities: both Freeports, both Qeynos, Neriak, and no land outside', () => {
  for (const z of ['freportw', 'freporte', 'freportn', 'qeynos', 'qeynos2', 'neriaka', 'neriakb', 'neriakc', 'cabeast', 'halas', 'thurgadina']) assert.ok(isTown(z), z)
  for (const z of ['ecommons', 'commons', 'qeytoqrg', 'nektulos', 'befallen', 'qcat', 'nobody']) assert.ok(!isTown(z), z)
  assert.deepEqual([...TOWN_ZONES], ZONES.filter((z) => zoneTypeOf(z.short, z.city === true) === 'city').map((z) => z.short))
})

test('the zone\'s own choice wins over Towns, and Towns over all zones', () => {
  const w = want({ towns: { merchant: false }, zones: { freportw: { merchant: true }, ecommons: { named: false } } })
  assert.deepEqual(['ecommons', 'qeynos', 'freportw', TOWNS].map((z) => isOnAt(w, z, 'merchant')), [true, false, true, false])
  assert.deepEqual(['ecommons', 'commons', 'qeynos'].map((z) => isOnAt(w, z, 'named')), [false, true, true])
  assert.deepEqual([levelAbove('freportw'), levelAbove('ecommons'), levelAbove(TOWNS), levelAbove('all')], [TOWNS, 'all', 'all', null])
  assert.deepEqual(kindsAt(w, 'commons'), DEFAULT_KINDS, 'a zone with nothing of its own is as all zones')
})

test('only a difference is stored, so a later change of the default reaches every kind left alone', () => {
  const start = want({})
  const own = ownWith(start, { level: TOWNS, kind: 'merchant', on: false })
  assert.deepEqual(own, { merchant: false })
  const levels = withOwn(NO_LEVELS, TOWNS, own)
  assert.equal(isOnAt({ kinds: [...DEFAULT_KINDS, 'guard'], levels }, 'qeynos', 'guard'), true)
  assert.deepEqual(ownWith({ kinds: DEFAULT_KINDS, levels }, { level: TOWNS, kind: 'merchant', on: true }), {}, 'back as above is no choice')
  assert.deepEqual(ownFor(start, 'befallen', ['banker']), Object.fromEntries(DEFAULT_KINDS.filter((k) => k !== 'banker').map((k) => [k, false])))
  assert.deepEqual(withOwn(want({ zones: { befallen: { quest: false } } }).levels ?? NO_LEVELS, 'befallen', {}), NO_LEVELS)
  // the player's word stays theirs while the default passes through it
  const off = { kinds: DEFAULT_KINDS.filter((k) => k !== 'merchant'), levels }
  assert.equal(isOnAt(off, 'qeynos', 'merchant'), false)
  assert.equal(isOnAt({ kinds: DEFAULT_KINDS, levels }, 'qeynos', 'merchant'), false)
})

test('what cannot be read follows the level above, and nothing else is lost', () => {
  for (const bad of [null, undefined, 5, 'x', [], { towns: 'x', zones: 7 }, { towns: null, zones: null }, { zones: { befallen: null, qeynos: {} } }]) assert.deepEqual(parseLevels(bad), NO_LEVELS)
  const raw: unknown = JSON.parse('{"towns":{"merchant":false,"boat":true,"quest":"no"},"zones":{"befallen":{"guard":true},"../x":{"guard":true},"__proto__":{"guard":true},"all":{"guard":true},"towns":{"guard":true},"Upper":{"guard":true}}}')
  assert.deepEqual(parseLevels(raw), { towns: { merchant: false }, zones: { befallen: { guard: true } } })
  assert.equal(isOnAt(want({}), 'constructor', 'merchant'), true)
})

test('a crowded zone is quieted there or in the towns, never in every zone', () => {
  const at = (w: PackWanted, zone: string, editing: string): string => levelToQuiet(w, { zone, editing, kind: 'merchant' })
  assert.deepEqual([at(want({}), 'freportw', 'all'), at(want({}), 'freportw', TOWNS), at(want({}), 'freportw', 'freportw'), at(want({}), 'ecommons', 'all')], [TOWNS, TOWNS, 'freportw', 'ecommons'])
  assert.equal(at(want({ zones: { freportw: { merchant: true } } }), 'freportw', 'all'), 'freportw', 'turning it off for towns would not reach it')
})

test('the words say where a kind is the other way', () => {
  const w = want({ towns: { merchant: false }, zones: { freportw: { merchant: true }, ecommons: { merchant: false } } })
  assert.equal(apartWords(w, 'all', 'merchant'), 'Off in Towns and East Commonlands')
  assert.equal(apartWords(w, TOWNS, 'merchant'), 'On in West Freeport')
  assert.equal(apartWords(w, 'all', 'banker') + apartWords(w, 'freportw', 'merchant'), '')
  assert.equal(placesList([TOWNS, 'freportw', 'ecommons', 'qeynos']), 'Towns, West Freeport and 2 more')
})

// ---- what the player's presses store --------------------------------------------------------------------

async function withStorage(run: (kept: Map<string, string>) => void | Promise<void>): Promise<void> {
  const kept = new Map<string, string>()
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  try {
    await run(kept)
  } finally {
    if (real === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
    else Object.defineProperty(globalThis, 'localStorage', real)
  }
}

test('every press acts on its own level, no press on all zones wipes another, and Undo brings back exactly what one changed', async () => {
  await withStorage((kept) => {
    for (const bad of ['{', '"x"', '{"towns":3}']) {
      kept.set(PACK_LEVELS_KEY, bad)
      assert.deepEqual(loadPackLevels(), NO_LEVELS, bad)
    }
    kept.clear()
    savePackKind('merchant', false, TOWNS)
    savePackKind('guard', true, 'freportw')
    const mine: PackLevels = { towns: { merchant: false }, zones: { freportw: { guard: true } } }
    assert.deepEqual(JSON.parse(kept.get(PACK_LEVELS_KEY) ?? ''), mine)
    assert.deepEqual([...kept.keys()], [PACK_LEVELS_KEY], 'all zones are as they were')

    savePackKindsAt('all', ['banker'])
    assert.deepEqual([loadPackKinds(), loadPackLevels()], [['banker'], mine], '"Only" for all zones leaves the others theirs')
    savePackKind('quest', true, 'befallen')
    undoPackMix()
    assert.deepEqual(new Set(loadPackKinds()), new Set(DEFAULT_KINDS))
    assert.deepEqual(loadPackLevels().zones.befallen, { quest: true }, 'and its Undo leaves a later choice elsewhere alone')
    savePackKind('merchant', false)
    resetPackChoices()
    assert.deepEqual(loadPackLevels().towns, mine.towns, 'Standard for all zones is not a reset of Towns')
    savePackKind('quest', true, 'befallen')
    clearPackLevel('befallen')

    savePackKindsAt(TOWNS, ['banker'])
    assert.deepEqual(kindsAt({ kinds: loadPackKinds(), levels: loadPackLevels() }, 'qeynos'), ['banker'])
    assert.deepEqual(kindsAt({ kinds: loadPackKinds(), levels: loadPackLevels() }, 'freportw'), ['banker', 'guard'])
    undoPackMix()
    assert.deepEqual(loadPackLevels(), mine)

    turnOffPackKind('dreadlands', 'named')
    assert.deepEqual(loadPackLevels().zones.dreadlands, { named: false })
    undoPackMix()
    assert.deepEqual(loadPackLevels(), mine)

    clearPackLevels()
    assert.deepEqual(loadPackLevels(), NO_LEVELS)
    undoPackMix()
    assert.deepEqual(loadPackLevels(), mine, 'clearing everything can be taken back')
    clearPackLevel(TOWNS)
    clearPackLevel('freportw')
    assert.deepEqual([loadPackLevels(), kept.has(packChoiceKey('merchant'))], [NO_LEVELS, false], 'cleared stays cleared: the start does not come back')
  })
})

/** The choices module as a new window of the app loads it: nothing held from this session, only what is stored. */
let windows = 0
const freshWindow = async (): Promise<typeof import('../src/renderer/src/features/maps/packChoices')> => {
  windows += 1
  return (await import(`../src/renderer/src/features/maps/packChoices.ts?window=${String(windows)}`)) as typeof import('../src/renderer/src/features/maps/packChoices')
}
type Choices = Awaited<ReturnType<typeof freshWindow>>
const merchantsIn = (c: Choices): Record<string, boolean> => {
  const now = { kinds: c.loadPackKinds(), levels: c.loadPackLevels() }
  return Object.fromEntries(['all', TOWNS, 'qeynos', 'freportw', 'ecommons'].map((l) => [l, isOnAt(now, l, 'merchant')]))
}
const EVERYWHERE = { all: true, [TOWNS]: true, qeynos: true, freportw: true, ecommons: true }
const NOT_IN_TOWNS = { all: true, [TOWNS]: false, qeynos: false, freportw: false, ecommons: true }

test('a player who never chose starts with merchants off in the towns, and one switch turns them on for good', async () => {
  await withStorage(async (kept) => {
    let c = await freshWindow()
    assert.deepEqual(merchantsIn(c), NOT_IN_TOWNS)
    assert.equal(kept.size, 0, 'looking stores nothing')
    c.savePackKind('merchant', true, TOWNS)
    assert.deepEqual(merchantsIn(c), EVERYWHERE)
    c = await freshWindow()
    assert.deepEqual(merchantsIn(c), EVERYWHERE, 'after a restart too')
    c.resetPackChoices()
    assert.deepEqual(merchantsIn(await freshWindow()), EVERYWHERE, 'Standard for all zones is not a reset of Towns')
  })
})

test('a first choice elsewhere, reset and Undo leave the towns as the player saw them', async () => {
  const presses: ((c: Choices) => void)[] = [
    (c) => c.savePackKind('guard', true),
    (c) => c.savePackKind('guard', true, 'freportw'),
    (c) => c.savePackKind('named', false, 'befallen'),
    (c) => c.resetPackChoices(),
    (c) => {
      c.savePackKindsAt('all', ['banker'])
      c.undoPackMix()
    },
    (c) => {
      c.clearPackLevel(TOWNS)
      c.undoPackMix()
    }
  ]
  for (const press of presses) {
    await withStorage(async () => {
      const c = await freshWindow()
      press(c)
      assert.deepEqual([merchantsIn(c), merchantsIn(await freshWindow())], [NOT_IN_TOWNS, NOT_IN_TOWNS], String(press))
    })
  }
})

test('a player with a choice of their own from before the start keeps it exactly, whatever they press next', async () => {
  const guard = packChoiceKey('guard')
  const shops = packChoiceKey('merchant')
  const own = (l: Partial<PackLevels>): string => JSON.stringify({ ...NO_LEVELS, ...l })
  const NOWHERE = Object.fromEntries(Object.keys(EVERYWHERE).map((l) => [l, false]))
  const before: [string, Record<string, string>, Record<string, boolean>][] = [
    ['all zones, another kind', { [guard]: '1' }, EVERYWHERE],
    ['all zones, merchants off', { [shops]: '0' }, NOWHERE],
    ['Towns, another kind', { [PACK_LEVELS_KEY]: own({ towns: { guard: true } }) }, EVERYWHERE],
    ['Towns, merchants off', { [PACK_LEVELS_KEY]: own({ towns: { merchant: false } }) }, NOT_IN_TOWNS],
    ['one zone', { [PACK_LEVELS_KEY]: own({ zones: { freportw: { merchant: false } } }) }, { ...EVERYWHERE, freportw: false }]
  ]
  for (const [name, stored, sees] of before) {
    await withStorage(async (kept) => {
      for (const [k, v] of Object.entries(stored)) kept.set(k, v)
      const c = await freshWindow()
      assert.deepEqual(merchantsIn(c), sees, name)
      assert.deepEqual(Object.fromEntries(kept), stored, `${name}: nothing rewritten by looking`)
      // the one choice they had goes back to the default: the towns must not follow
      c.savePackKind('guard', true)
      c.savePackKind('guard', false)
      assert.deepEqual(merchantsIn(await freshWindow()), sees, `${name}: a kind there and back`)
      if (sees.all) {
        c.resetPackChoices()
        assert.deepEqual(merchantsIn(await freshWindow()), sees, `${name}: Standard for all zones`)
      }
    })
  }
})

// ---- the marks, the files and "out of date" --------------------------------------------------------------

const SHOPS = sources([mob('Shop', { page: 'Shop (Qeynos)', zones: ['South Qeynos'], merchant: true }), mob('Bank', { page: 'Bank (Qeynos)', zones: ['South Qeynos'], class: 'Banker' })])
const TOWNS_QUIET = want({ towns: { merchant: false, zoneline: false } })

test('the numbers are the places in the zones a switch decides', () => {
  const marks = packMarkers(SHOPS, TOWNS_QUIET)
  const lines = { qeynos: 3, befallen: 1 }
  const n = (level: string, kind: MarkerKind): number => countsAt(marks, TOWNS_QUIET, level, lines)[kind]
  const plain = packMarkers(SHOPS, DEFAULT_KINDS)
  assert.equal(n('all', 'merchant'), plain.counts.merchant - 1, 'without the town\'s')
  assert.deepEqual([n(TOWNS, 'merchant'), n('qeynos', 'merchant'), n('befallen', 'banker')], [1, 1, 1])
  assert.deepEqual([n('all', 'zoneline'), n(TOWNS, 'zoneline'), n('nowhere', 'zoneline')], [1, 3, 0])
  assert.deepEqual(marks.zones, packMarkers(SHOPS, { kinds: DEFAULT_KINDS, levels: parseLevels(JSON.parse(JSON.stringify(TOWNS_QUIET.levels))) }).zones)
})

test('a town\'s files differ from an outdoor zone\'s, and the mark file keeps what they were made for', async () => {
  await withGame(async ({ root, maps, pack }) => {
    writeFileSync(join(maps, 'qeynos.txt'), BASE)
    writeFileSync(join(maps, 'qeynos_1.txt'), `${SEAM}\r\n`)
    const make = async (w: PackWanted): Promise<Record<string, string>> => {
      const { zones } = packMarkers(SHOPS, w)
      const req = safePackRequest(JSON.parse(JSON.stringify({ zones, ...w, symbols: true, key: packKey(zones) } satisfies Omit<PackRequest, 'kinds'> & PackWanted)))
      assert.ok(req !== null)
      const r = await generatePack(req.zones, { eqRoot: root, now: () => 1 }, req)
      assert.ok(r.ok)
      return Object.fromEntries(readdirSync(pack).map((f) => [f, readFileSync(join(pack, f), 'latin1')]))
    }
    const plain = await make(want({}))
    assert.equal((await packStatus(root)).made?.levels, undefined, 'nothing apart, nothing kept')
    const quiet = await make(TOWNS_QUIET)
    for (const f of Object.keys(plain).filter((n) => !n.startsWith('qeynos') && n.endsWith('.txt'))) assert.equal(quiet[f], plain[f], f)
    assert.match(quiet['befallen_3.txt'], /Shop/)
    assert.match(quiet['befallen_1.txt'], /to_West_Commonlands/)
    assert.match(plain['qeynos_3.txt'], /Shop/)
    assert.doesNotMatch(quiet['qeynos_3.txt'], /Shop/)
    assert.match(quiet['qeynos_1.txt'], /Bank/)
    assert.doesNotMatch(quiet['qeynos_1.txt'], /to_West_Commonlands/, 'the game\'s zone lines are asked zone by zone too')

    const status = await packStatus(root)
    assert.deepEqual([status.made?.levels, status.made?.counts?.zoneline, status.zoneLines], [TOWNS_QUIET.levels, 1, { befallen: 1, qeynos: 1 }])
    const key = packKey(packMarkers(SHOPS, TOWNS_QUIET).zones)
    assert.equal(packStale(status, { ...TOWNS_QUIET, symbols: true }, key), '')
    assert.match(packStale(status, { ...want({}), symbols: true }, key), /choices differ/)
    assert.match(packStale(status, { ...want({ ...TOWNS_QUIET.levels, zones: { befallen: { quest: false } } }), symbols: true }, key), /choices differ/)
    // said twice, it is still the same maps
    assert.equal(packStale(status, { ...want({ ...TOWNS_QUIET.levels, zones: { qeynos: { merchant: false } } }), symbols: true }, key), '')
  })
})

test('one choice stored in two ways is one choice', () => {
  assert.ok(sameWanted(want({}), { kinds: [...DEFAULT_KINDS].reverse() }))
  assert.ok(sameWanted(want({ towns: { merchant: true } }), want({})))
  assert.ok(!sameWanted(want({ zones: { zzmap: { zoneline: false } } }), want({})), 'a map the zone table does not know counts too')
})

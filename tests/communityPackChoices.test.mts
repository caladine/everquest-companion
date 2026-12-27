// WHAT GOES ON THE IN-GAME MAP PACK (src/shared/mapMarkers.ts, features/maps/packMarkers.ts, packChoices.ts, packWords.ts): the kinds,
// the player's switches, the symbols, and what the Cartographer view says of the pack on disk. Every folder is a temp one.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generatePack, packStatus } from '../src/main/maps/communityPack'
import { PACK_FOLDER, PACK_MARK_FILE } from '../src/main/maps/packFolder'
import { parseMapText } from '../src/main/maps/parseMap'
import { nodeGameFileIo, type GameFileIo } from '../src/main/macros/gameFileSend'
import { PACK_SYMBOLS_KEY, isDefaultChoices, loadPackKinds, loadPackSymbols, packChoiceKey, resetPackChoices, savePackKind, savePackSymbols } from '../src/renderer/src/features/maps/packChoices'
import { CROWDED, mobMarkerKinds, packKey, packMarkers } from '../src/renderer/src/features/maps/packMarkers'
import { packCrowded, packLeftOut, packRefused, packStale, packSummary, packTrouble } from '../src/renderer/src/features/maps/packWords'
import { DEFAULT_KINDS, MARKER_KINDS, PACK_STYLES, noCounts, portLandings, symbolReach, voidlingMarker, type MapMarker, type MarkerKind } from '../src/shared/mapMarkers'
import { contrastRatio } from '../src/shared/quests/questLegend'
import type { VoidlingSpot } from '../src/shared/voidlings'
import type { ZonePort } from '../src/shared/zoneTravel'
import { mark, withGame, snapshot, MARKS, mob, GIVERS, NPCS, sources, befallen } from './communityPackFixture.mjs'

// ---- the marks ---------------------------------------------------------------------------------------

test('ports share a mark per landing, and no spot means no mark', () => {
  const port = (via: ZonePort['via'], at?: ZonePort['at']): ZonePort => ({ zone: 'commons', zoneName: 'West Commonlands', via, spell: via, group: false, ...(at === undefined ? {} : { at }) })
  const all = [port('wizard', { x: 5, y: 5, z: 3 }), port('druid', { x: 5.1, y: 5 }), port('item', { x: 90, y: 90 }), port('druid')]
  assert.deepEqual(portLandings(all, 'commons').map((l) => [l.marker.label, l.marker.x, l.ports.length]), [['Druid / Wizard port', 5, 2], ['Item port', 90, 1]])
  assert.deepEqual(portLandings(all, 'commons', { minX: 0, maxX: 10, minY: 0, maxY: 10, minZ: 0, maxZ: 0 }).length, 1)
  assert.deepEqual(portLandings(all, 'befallen'), [])
  const spot: VoidlingSpot = { zone: 'x', visits: 0, raidLocs: [], seed: [], seedLast: '', raids: ['Trakanon'], instances: [], wiki: [] }
  assert.equal(voidlingMarker(spot), null)
  assert.equal(voidlingMarker(undefined), null)
  assert.deepEqual(voidlingMarker({ ...spot, loc: [10, -20, 5] }), { kind: 'voidling', x: 20, y: -10, z: 5, label: 'Voidling: Trakanon' })
})

test('an NPC is each kind the data says it is, shown as the first one switched on', () => {
  for (const [m, kinds] of NPCS) assert.deepEqual(mobMarkerKinds(m, GIVERS), kinds, m.name)
  const kindOf = (name: string, on: readonly MarkerKind[]): string | undefined => befallen(on).find((m) => m.label.startsWith(name))?.kind
  assert.equal(kindOf('Giving Shop', DEFAULT_KINDS), 'quest')
  assert.equal(kindOf('Giving Shop', ['merchant']), 'merchant', 'no quest NPCs still leaves the shop')
  assert.equal(kindOf('Giving Shop', ['banker']), undefined)
})

test('each kind switches on and off alone, with a count either way', () => {
  for (const k of MARKER_KINDS) {
    if (k === 'zoneline') continue
    const only = packMarkers(sources(), [k])
    assert.ok(only.zones.every((z) => z.markers.every((m) => m.kind === k || m.also?.includes(k))), k)
    const without = packMarkers(sources(), MARKER_KINDS.filter((x) => x !== k))
    assert.ok(without.zones.every((z) => z.markers.every((m) => m.kind !== k && m.also?.includes(k) !== true)), k)
    assert.equal(packMarkers(sources(), MARKER_KINDS).counts[k], without.counts[k], `${k}: the count says what switching it on adds`)
  }
  assert.deepEqual(packMarkers(sources(), []).zones, [])
  // a landing two kinds share stays, and its label names only the one that is on
  assert.deepEqual(befallen(['druidPort', 'itemPort']).map((m) => [m.kind, m.also, m.label]), [['druidPort', ['itemPort'], 'Druid / Item port']])
  assert.deepEqual(befallen(['itemPort']).map((m) => [m.kind, m.label]), [['itemPort', 'Item port']])
})

test('a mark switched on with no spot is counted, not placed', () => {
  const src = sources([mob('Lost', { loc: undefined, drops: ['Sword'] }), mob('Two places', { zones: ['Befallen', 'Crushbone'], drops: ['Sword'] })])
  assert.equal(packMarkers(src, DEFAULT_KINDS).noSpot.mobs, 3, 'the lost one, and the one in two zones once in each')
  assert.equal(packMarkers(src, ['banker']).noSpot.mobs, 0)
})

test('a crowd is told of only when the player added to it', () => {
  const many = Array.from({ length: CROWDED + 1 }, (_, i) => mob(`Folk${String(i)}`, { loc: [{ ns: i, ew: i }] }))
  const src = sources(many)
  assert.deepEqual(packMarkers(src, DEFAULT_KINDS).crowded, [])
  const { crowded } = packMarkers(src, [...DEFAULT_KINDS, 'townsfolk'])
  assert.deepEqual(crowded.map((c) => [c.name, c.layer]), [['Befallen', 3]])
  assert.match(packCrowded(crowded), /^Crowded with these choices: Befallen \(\d+ on button 3\)\.$/)
  assert.equal(packCrowded([]), '')
})

// ---- the player's choices ----------------------------------------------------------------------------

test('the choices are kept, reset, and fall back to the default when what is stored is not a choice', () => {
  const kept = new Map<string, string>()
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  try {
    for (const bad of ['', 'yes', '{"on":', 'null']) for (const k of MARKER_KINDS) kept.set(packChoiceKey(k), bad)
    assert.ok(isDefaultChoices({ kinds: loadPackKinds(), symbols: loadPackSymbols() }), 'unreadable is the default')
    kept.clear()
    kept.set(packChoiceKey('merchant'), '0')
    kept.set(packChoiceKey('guard'), '1')
    kept.set(PACK_SYMBOLS_KEY, '0')
    assert.deepEqual(new Set(loadPackKinds()), new Set([...DEFAULT_KINDS.filter((k) => k !== 'merchant'), 'guard']), 'the stored choices come back')
    assert.equal(loadPackSymbols(), false)
    kept.clear()
    savePackKind('voidling', false)
    savePackKind('guard', true)
    savePackSymbols(false)
    assert.deepEqual([...kept], [[packChoiceKey('voidling'), '0'], [packChoiceKey('guard'), '1'], [PACK_SYMBOLS_KEY, '0']])
    resetPackChoices()
    assert.equal(kept.size, 0)
    assert.ok(isDefaultChoices({ kinds: loadPackKinds(), symbols: loadPackSymbols() }))
  } finally {
    if (real === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
    else Object.defineProperty(globalThis, 'localStorage', real)
  }
})

test('the default choices are the first pack, kind for kind', () => {
  assert.deepEqual(MARKER_KINDS.filter((k) => !DEFAULT_KINDS.includes(k)), ['unnamed', 'guard', 'townsfolk'])
  // what the first pack wrote, before there were choices: named and other mobs in one look, bankers and guildmasters in one
  const look = (k: MarkerKind): unknown => [PACK_STYLES[k].layer, PACK_STYLES[k].rgb, PACK_STYLES[k].size]
  assert.deepEqual(look('other'), look('named'))
  assert.deepEqual(look('banker'), look('guildmaster'))
  assert.deepEqual(look('druidPort'), look('wizardPort'))
})

test('regenerating without a kind takes its marks off, everything off is still a whole pack, and all back on is the first pack', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const others = snapshot(maps, pack)
    const make = async (kinds: readonly MarkerKind[]): Promise<Record<string, string>> => {
      const { zones } = packMarkers(sources(), kinds)
      const r = await generatePack(zones, { eqRoot: root, now: () => 1 }, { kinds: [...kinds], symbols: true, key: packKey(zones) })
      assert.ok(r.ok)
      assert.deepEqual([r.failed, r.kept], [[], []])
      return Object.fromEntries(readdirSync(pack).map((f) => [f, readFileSync(join(pack, f), 'latin1')]))
    }
    const first = await make(DEFAULT_KINDS)
    assert.match(first['befallen_3.txt'], /Shop/)
    const noShops = await make(DEFAULT_KINDS.filter((k) => k !== 'merchant'))
    assert.doesNotMatch(noShops['befallen_3.txt'], /^P.* Shop\r$/m)
    assert.match(noShops['befallen_3.txt'], /Bank/)
    const nothing = await make([])
    assert.deepEqual(Object.keys(nothing), Object.keys(first), 'every file is still there')
    assert.deepEqual(['befallen_1.txt', 'befallen_2.txt', 'befallen_3.txt'].map((f) => nothing[f]), ['', '', ''], 'the zone line is off too')
    assert.equal(nothing['befallen.txt'], first['befallen.txt'], "the game's own lines stay")
    assert.deepEqual(await make(DEFAULT_KINDS), first)
    assert.deepEqual(snapshot(maps, pack), others)
  })
})

test('the tab is told what is on disk: none, ours and with what, cut short, an older pack, a stranger, no game', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const succor = { kinds: ['succor'] as const, symbols: true }
    assert.deepEqual(await packStatus(root), { state: 'none', name: PACK_FOLDER, dir: pack, zoneLines: 1 })
    await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root, now: () => 5 }, { kinds: ['succor'], symbols: true, key: 'k' })
    const ours = await packStatus(root)
    assert.deepEqual([ours.state, ours.made?.at, ours.made?.kinds, ours.made?.key, ours.made?.zones], ['ours', 5, ['succor'], 'k', 2])
    assert.equal(packStale(ours, succor, 'k'), '')
    assert.match(packStale(ours, { ...succor, symbols: false }, 'k'), /choices differ/)
    assert.match(packStale(ours, { kinds: ['succor', 'named'], symbols: true }, 'k'), /choices differ/)
    assert.match(packStale(ours, succor, 'other'), /marks changed/)

    const markFile = join(pack, PACK_MARK_FILE)
    const text = JSON.parse(readFileSync(markFile, 'utf8')) as Record<string, unknown>
    writeFileSync(markFile, JSON.stringify({ ...text, made: null }))
    assert.match(packStale(await packStatus(root), succor, 'k'), /did not finish/)
    writeFileSync(markFile, JSON.stringify({ ...text, made: { at: 'x', kinds: 7 } }))
    assert.equal((await packStatus(root)).made, undefined, 'a run that cannot be read is no run')
    delete text.made
    writeFileSync(markFile, JSON.stringify(text))
    const older = await packStatus(root)
    assert.deepEqual(older.made?.kinds, DEFAULT_KINDS)
    assert.equal(packStale(older, { kinds: DEFAULT_KINDS, symbols: false }, 'k'), '')
    assert.match(packStale(older, { kinds: DEFAULT_KINDS, symbols: true }, 'k'), /choices differ/, 'the first packs had no symbols')

    rmSync(markFile)
    assert.equal((await packStatus(root)).state, 'foreign')
    assert.equal((await packStatus(join(maps, 'nowhere'))).state, 'no-maps')
    assert.equal((await packStatus('')).state, 'no-maps')
  })
})

test('a run that could not write every file is not told as finished', async () => {
  await withGame(async ({ root }) => {
    const oneBad: GameFileIo = { ...nodeGameFileIo, replace: (p, b) => (p.endsWith('befallen_1.txt') ? Promise.reject(new Error('locked')) : nodeGameFileIo.replace(p, b)) }
    await generatePack([], { eqRoot: root, io: oneBad })
    const s = await packStatus(root)
    assert.deepEqual([s.state, s.made], ['ours', undefined])
  })
})

// ---- symbols ------------------------------------------------------------------------------------------

const SHAPED: [MarkerKind, number][] = [['druidPort', 12], ['wizardPort', 10], ['succor', 12], ['voidling', 4]]

test('four kinds have a symbol: a closed outline centred on the spot, never past its reach', () => {
  assert.deepEqual(new Set(MARKER_KINDS.filter((k) => PACK_STYLES[k].shape !== undefined)), new Set(SHAPED.map(([k]) => k)))
  for (const [kind, sides] of SHAPED) {
    const shape = PACK_STYLES[kind].shape ?? []
    assert.equal(shape.length, sides, kind)
    for (const axis of [0, 1]) assert.ok(Math.abs(shape.reduce((n, p) => n + p[axis], 0)) < 1e-9, `${kind} is centred`)
    assert.ok(Math.abs(Math.max(...shape.map(([x, y]) => Math.hypot(x, y))) - 1) < 1e-9, kind)
  }
})

test('a symbol is sized by the map: a floor in a tiny zone, a share of a middling one, a ceiling in a huge one', () => {
  const wide = (n: number): number => symbolReach({ minX: 0, maxX: n, minY: 0, maxY: n / 2, minZ: 0, maxZ: 0 })
  assert.equal(wide(228), 6)
  assert.ok(Math.abs(wide(2000) - 24) < 1e-9)
  assert.equal(wide(23_126), 200)
})

test('symbols go on the layer of their label, in its colour, at its height; the label moves clear; off is the first pack', async () => {
  await withGame(async ({ root, pack }) => {
    const markers: MapMarker[] = [...SHAPED.map(([kind], i) => ({ ...mark(kind, 10 * i, 500, kind), z: 7 })), mark('named', 5, 5, 'Boss'), mark('merchant', 50, 50, 'Shop')]
    const make = async (symbols: boolean): Promise<string[]> => {
      const r = await generatePack([{ zone: 'befallen', markers }], { eqRoot: root }, { kinds: [...DEFAULT_KINDS], symbols, key: '' })
      assert.ok(r.ok)
      return ['', '_1', '_2', '_3'].map((n) => readFileSync(join(pack, `befallen${n}.txt`), 'latin1'))
    }
    const plain = await make(false)
    const drawn = await make(true)
    assert.equal(drawn[0], plain[0], 'the walls are the game\'s')
    assert.deepEqual(drawn.slice(2), plain.slice(2), 'mobs and people are words only')
    assert.equal(parseMapText(plain[1], 1).lines.count, 0)
    const got = parseMapText(drawn[1], 1)
    assert.equal(got.lines.count, 38)
    // the seam's extent is 1,000 units, so a symbol reaches 12
    let at = 0
    SHAPED.forEach(([kind, sides], i) => {
      const c = got.lines.coords.slice(at * 6, (at + sides) * 6)
      const xs = c.filter((_, j) => j % 3 === 0)
      const ys = c.filter((_, j) => j % 3 === 1)
      assert.ok(Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - 500) < 1.3 && Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - 10 * i) < 1e-3, kind)
      assert.ok(xs.every((x) => Math.abs(x - 10 * i) <= 12.0001))
      assert.ok(c.filter((_, j) => j % 3 === 2).every((z) => z === 7))
      assert.deepEqual(got.lines.rgb.slice(at * 3, at * 3 + 3), PACK_STYLES[kind].rgb)
      const label = got.points.find((p) => p.label === kind)
      assert.ok(label !== undefined && label.x > 10 * i + 12 && label.y === 500, 'its label is just right of it')
      at += sides
    })
    assert.deepEqual(await make(true), drawn, 'a second run does not pile them up')
    assert.deepEqual(await make(false), plain)
  })
})

test('every mark can be read on a light and on a dark map ground, and each kind has its button', () => {
  const hex = (rgb: readonly number[]): string => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`
  for (const k of MARKER_KINDS) for (const ground of ['#b8ae95', '#0c0b0b']) assert.ok(k === 'zoneline' || contrastRatio(hex(PACK_STYLES[k].rgb), ground) >= 2.5, `${k} on ${ground}`)
  const on = (layer: number): string[] => MARKER_KINDS.filter((k) => PACK_STYLES[k].layer === layer)
  assert.deepEqual(on(1), ['zoneline', 'succor', 'druidPort', 'wizardPort', 'itemPort', 'voidling'])
  assert.deepEqual(on(2), ['named', 'other', 'unnamed'])
  assert.deepEqual(on(3), ['quest', 'merchant', 'banker', 'guildmaster', 'guard', 'townsfolk'])
})

test('the words name what was written, what was not, and what to do about it', () => {
  const r = { ok: true as const, name: PACK_FOLDER, dir: 'x', again: false, zones: 1, counts: { ...noCounts(), succor: 1, named: 1200 }, offMap: 1, noMap: 0, kept: [], failed: [] }
  assert.equal(packSummary(r), '1 zone: 1 succor point, 1,200 named mob spots.')
  assert.equal(packSummary({ zones: 2, counts: noCounts() }), '2 zones, with no marks.')
  const noSpot = { voidlings: 2, ports: 0, mobs: 1 }
  assert.deepEqual(packLeftOut({ noSpot }, r), ['No known spot: 2 voidlings, 1 NPC.', "Outside the zone's map, or in a zone with no game map: 1 mark."])
  assert.deepEqual(packLeftOut({ noSpot }), ['No known spot: 2 voidlings, 1 NPC.'])
  assert.equal(packTrouble(r), '')
  assert.match(packTrouble({ ...r, failed: ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt', 'f.txt'] }), /e\.txt and 1 more/)
  assert.match(packRefused('foreign-folder'), /did not make it/)
})

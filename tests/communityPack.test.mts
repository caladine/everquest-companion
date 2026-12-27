// THE IN-GAME MAP PACK (src/main/maps/communityPack.ts, writeMap.ts, src/shared/mapMarkers.ts, features/maps/packMarkers.ts):
// what lands in the files, and above all what the writer may touch. Every folder here is a temp one; the real game folder is
// never opened.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generatePack, safePackZones } from '../src/main/maps/communityPack'
import { PACK_FOLDER, PACK_MARK_FILE, isOwnPack } from '../src/main/maps/packFolder'
import { discoverPacks } from '../src/main/maps/packs'
import { parseMapText } from '../src/main/maps/parseMap'
import { LABEL_MAX, formatMap, mapLabel } from '../src/main/maps/writeMap'
import { nodeGameFileIo, type GameFileIo } from '../src/main/macros/gameFileSend'
import { landingSpot } from '../src/main/zonePorts'
import { mobMarkerKind, packMarkers } from '../src/renderer/src/features/maps/packMarkers'
import { packLeftOut, packRefused, packSummary, packTrouble } from '../src/renderer/src/features/maps/packWords'
import { mapFromLoc } from '../src/shared/mapLoc'
import { MARKER_KINDS, PACK_STYLES, noCounts, portLandings, succorMarker, voidlingMarker, type MapMarker } from '../src/shared/mapMarkers'
import type { MobEntry } from '../src/shared/mobTypes'
import { contrastRatio } from '../src/shared/quests/questLegend'
import { succorPointOf } from '../src/shared/succor'
import type { VoidlingSpot } from '../src/shared/voidlings'
import type { ZonePort } from '../src/shared/zoneTravel'

// The game's own Befallen seam, as its default map writes it (befallen_1.txt).
const SEAM = 'P -31.9430, 75.5264, -0.8014, 150, 0, 200, 3, to_West_Commonlands'
const BASE = 'L -200.0000, 0.0000, 0.0000, 300.0000, 1000.0000, -90.6200, 128, 128, 128\r\nL 1.5, 2.25, 3, 4, 5, 6, 0, 0, 255\r\n'

const mark = (kind: MapMarker['kind'], x: number, y: number, label: string): MapMarker => ({ kind, x, y, label })

/** A temp game folder with two default maps and another author's pack; `run` gets it, and it is removed after. */
async function withGame(run: (g: { root: string; maps: string; pack: string }) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'eq-pack-'))
  const maps = join(root, 'maps')
  mkdirSync(join(maps, 'brewall'), { recursive: true })
  writeFileSync(join(maps, 'befallen.txt'), BASE)
  writeFileSync(join(maps, 'befallen_1.txt'), `${SEAM}\r\n`)
  writeFileSync(join(maps, 'Crushbone.txt'), BASE)
  writeFileSync(join(maps, 'brewall', 'befallen_1.txt'), 'P 1, 1, 0, 0, 0, 0, 2, Somebody_Elses_Label\r\n')
  try {
    await run({ root, maps, pack: join(maps, PACK_FOLDER) })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** Every file under a folder with its text, so "nothing else changed" is one compare. */
function snapshot(dir: string, skip: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(f.parentPath, f.name)
    if (f.isFile() && !path.startsWith(skip)) out[path] = readFileSync(path, 'latin1')
  }
  return out
}

const MARKS: MapMarker[] = [
  mark('succor', -35, 75, 'Succor'),
  { ...mark('named', 161, 795, 'Kahaptra Z`Taj (22)'), z: -70 },
  mark('merchant', 10, 20, 'Merchant Kweili'),
  mark('merchant', 10.2, 20.1, 'Merchant Kwein')
]

test('the pack reads back through the app\'s own parser: the default map kept, the marks where they were put', async () => {
  await withGame(async ({ root, pack }) => {
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(r.ok)
    assert.equal(r.zones, 2, 'a zone with no marks is written too')
    assert.deepEqual(r.counts, { ...noCounts(), succor: 1, named: 1, merchant: 2 })
    const read = (n: string, layer: 0 | 1 | 2 | 3): ReturnType<typeof parseMapText> => parseMapText(readFileSync(join(pack, n), 'latin1'), layer)
    assert.deepEqual(read('befallen.txt', 0).lines, parseMapText(BASE, 0).lines)
    const one = read('befallen_1.txt', 1)
    assert.equal(one.skipped, 0)
    assert.deepEqual(one.points[0], parseMapText(SEAM, 1).points[0], "the game's own zone line, unchanged")
    assert.deepEqual([one.points[1].x, one.points[1].y, one.points[1].z, one.points[1].label], [-35, 75, 0, 'Succor'])
    const [named] = read('befallen_2.txt', 2).points
    assert.deepEqual([named.x, named.y, named.z, named.display], [161, 795, -70, 'Kahaptra Z`Taj (22)'])
    const town = read('befallen_3.txt', 3).points
    assert.deepEqual(town.map((p) => p.display), ['Merchant Kweili / Merchant Kwein'], 'marks on one spot share a label')
    assert.deepEqual(readdirSync(pack).filter((f) => f.startsWith('crushbone')), ['crushbone.txt', 'crushbone_1.txt', 'crushbone_2.txt', 'crushbone_3.txt'])
    const all = readdirSync(pack).map((f) => readFileSync(join(pack, f), 'latin1')).join('')
    assert.ok(!all.includes('Somebody_Elses_Label'), "another author's labels never reach the pack")
  })
})

test('the /loc conversion puts the wiki\'s Befallen succor point beside the seam the game draws', () => {
  // The wiki: "-75, 35, Zone line to West Commons". The game's map: to_West_Commonlands at -31.9, 75.5.
  const p = succorPointOf('befallen')
  assert.deepEqual(p?.loc, [-75, 35])
  const m = succorMarker('befallen')
  const seam = parseMapText(SEAM, 1).points[0]
  assert.ok(m !== null && Math.hypot(m.x - seam.x, m.y - seam.y) < 10)
  // Any other reading of the two numbers is far from it.
  for (const [x, y] of [[-75, 35], [35, -75], [35, 75]]) assert.ok(Math.hypot(x - seam.x, y - seam.y) > 40)
  assert.deepEqual(mapFromLoc({ ns: 155, ew: -411, z: 15 }), { x: 411, y: -155, z: 15 })
  assert.deepEqual(landingSpot('478,1427,-48'), { x: -1427, y: -478, z: -48 })
})

test('a label cannot break its record', () => {
  assert.equal(mapLabel('Drusella, the "Lost"\r\nP 1, 2'), 'Drusella_the_"Lost"P_1_2')
  assert.equal(mapLabel('Zo\u00eb\u2019s  Shop '), "Zoe's_Shop")
  assert.equal(mapLabel('x'.repeat(300)).length, LABEL_MAX)
  const text = formatMap({ coords: [], rgb: [], count: 0 }, [{ x: -0.00004, y: 1 / 3, z: 0, r: 1, g: 2, b: 3, size: 2, label: mapLabel('a, b') }])
  assert.equal(parseMapText(text, 1).points[0].label, 'a_b')
  assert.equal(formatMap({ coords: [], rgb: [], count: 0 }, []), '')
})

test('generating again replaces only what the app wrote; a file the player changed stays', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const before = snapshot(maps, pack)
    assert.ok((await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })).ok)
    writeFileSync(join(pack, 'crushbone_1.txt'), 'P 1, 1, 0, 0, 0, 0, 2, My_Camp\r\n')
    writeFileSync(join(pack, 'notes.txt'), 'mine')
    const again = await generatePack([{ zone: 'befallen', markers: [mark('succor', 5, 5, 'Succor')] }], { eqRoot: root })
    assert.ok(again.ok && again.again)
    assert.deepEqual(again.kept, ['crushbone_1.txt'])
    assert.match(readFileSync(join(pack, 'crushbone_1.txt'), 'latin1'), /My_Camp/)
    assert.equal(readFileSync(join(pack, 'notes.txt'), 'latin1'), 'mine')
    assert.match(readFileSync(join(pack, 'befallen_1.txt'), 'latin1'), /P 5\.0000, 5\.0000/)
    assert.equal(readFileSync(join(pack, 'befallen_2.txt'), 'latin1'), '', 'a mark that is gone is gone from the map')
    assert.deepEqual(snapshot(maps, pack), before, 'no other map file moved')
  })
})

test('a zone the game no longer has loses its files, and only while they are as the app wrote them', async () => {
  await withGame(async ({ root, maps, pack }) => {
    await generatePack([], { eqRoot: root })
    writeFileSync(join(pack, 'crushbone_2.txt'), 'changed')
    rmSync(join(maps, 'Crushbone.txt'))
    const r = await generatePack([], { eqRoot: root })
    assert.ok(r.ok)
    assert.deepEqual(readdirSync(pack).filter((f) => f.startsWith('crushbone')), ['crushbone_2.txt'])
    assert.deepEqual(r.kept, ['crushbone_2.txt'])
  })
})

test('a folder of that name the app did not make is refused and left alone', async () => {
  await withGame(async ({ root, maps, pack }) => {
    mkdirSync(pack)
    writeFileSync(join(pack, 'befallen.txt'), 'theirs')
    const before = snapshot(maps, '-')
    for (const markText of [null, '{}', 'not json', '{"madeBy":"someone else","version":1,"files":{}}']) {
      if (markText !== null) writeFileSync(join(pack, PACK_MARK_FILE), markText)
      const r = await generatePack([], { eqRoot: root })
      assert.deepEqual(r, { ok: false, reason: 'foreign-folder', dir: pack })
      assert.equal(isOwnPack(maps, PACK_FOLDER), false)
    }
    rmSync(join(pack, PACK_MARK_FILE))
    assert.deepEqual(snapshot(maps, '-'), before)
  })
})

test('a link of that name is refused, even to a folder the app made', async () => {
  await withGame(async ({ root, maps, pack }) => {
    await generatePack([], { eqRoot: root })
    const elsewhere = mkdtempSync(join(tmpdir(), 'eq-pack-link-'))
    try {
      writeFileSync(join(elsewhere, PACK_MARK_FILE), readFileSync(join(pack, PACK_MARK_FILE)))
      rmSync(pack, { recursive: true })
      symlinkSync(elsewhere, join(maps, PACK_FOLDER), 'junction')
      const r = await generatePack([], { eqRoot: root })
      assert.equal(r.ok ? '' : r.reason, 'foreign-folder')
      assert.deepEqual(readdirSync(elsewhere), [PACK_MARK_FILE])
    } finally {
      rmSync(elsewhere, { recursive: true, force: true })
    }
  })
})

test('no game folder, no maps folder and no game maps each say so and make nothing', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const reason = async (eqRoot: string): Promise<string> => {
      const r = await generatePack([], { eqRoot })
      return r.ok ? 'ok' : r.reason
    }
    assert.equal(await reason(''), 'no-maps-folder')
    assert.equal(await reason(join(root, 'gone')), 'no-maps-folder')
    for (const f of ['befallen.txt', 'befallen_1.txt', 'Crushbone.txt']) rmSync(join(maps, f))
    assert.equal(await reason(root), 'no-game-maps')
    assert.equal(existsSync(pack), false)
  })
})

test('a refused write says why, and one file that fails does not stop the rest', async () => {
  await withGame(async ({ root, pack }) => {
    const denied = Object.assign(new Error('denied'), { code: 'EPERM' })
    const noMark: GameFileIo = { ...nodeGameFileIo, createNew: () => Promise.reject(denied) }
    assert.deepEqual(await generatePack([], { eqRoot: root, io: noMark }), { ok: false, reason: 'no-permission', dir: pack })
    assert.equal(existsSync(pack), false, 'the empty folder it made is taken away')

    const oneBad: GameFileIo = { ...nodeGameFileIo, replace: (p, b) => (p.endsWith('befallen_1.txt') ? Promise.reject(denied) : nodeGameFileIo.replace(p, b)) }
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root, io: oneBad })
    assert.ok(r.ok)
    assert.deepEqual(r.failed, ['befallen_1.txt'])
    assert.ok(existsSync(join(pack, 'befallen_2.txt')))
    // The next run writes the one that failed: nothing of a cut-short run looks foreign.
    const next = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(next.ok)
    assert.deepEqual([next.failed, next.kept], [[], []])
    assert.ok(existsSync(join(pack, 'befallen_1.txt')))
  })
})

test('marks off the drawing or in a zone with no game map are counted, not written', async () => {
  await withGame(async ({ root }) => {
    const r = await generatePack([{ zone: 'befallen', markers: [mark('named', 9000, 9000, 'Far')] }, { zone: 'hole', markers: [mark('succor', 1, 1, 'Succor')] }], { eqRoot: root })
    assert.ok(r.ok)
    assert.deepEqual([r.offMap, r.noMap, r.counts], [1, 1, noCounts()])
  })
})

test('a request is checked: zone names cannot leave the folder, marks are numbers and known kinds', () => {
  const ok = [{ zone: 'Befallen', markers: [mark('succor', 1, 2, 'Succor')] }]
  assert.equal(safePackZones(ok)?.[0].zone, 'befallen')
  for (const zone of ['../x', '..\\x', 'a/b', 'C:x', '', '.hidden', 7]) assert.equal(safePackZones([{ zone, markers: [] }]), null, String(zone))
  for (const bad of [{ kind: 'boat' }, { x: Number.NaN }, { y: Infinity }, { z: 'high' }, { label: 5 }, { kind: 'toString' }]) {
    assert.equal(safePackZones([{ zone: 'befallen', markers: [{ ...mark('succor', 1, 2, 'S'), ...bad }] }]), null)
  }
  for (const bad of [null, {}, 'x', [null], [{ zone: 'befallen' }]]) assert.equal(safePackZones(bad), null)
})

test('the app does not read its own pack back as a map pack', async () => {
  await withGame(async ({ root, maps }) => {
    const ids = (): string[] => discoverPacks({ eqRoot: root }).map((p) => p.pack.id)
    const before = ids()
    await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(isOwnPack(maps, PACK_FOLDER))
    assert.deepEqual(ids(), before)
    rmSync(join(maps, PACK_FOLDER, PACK_MARK_FILE))
    assert.deepEqual(ids(), [...before, PACK_FOLDER.toLowerCase()], "somebody's own folder of that name is a pack like any other")
  })
})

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

test('mobs are sorted into named, quest, merchant and service; guards are left out; a mob with no spot gets no mark', () => {
  const mob = (name: string, o: Partial<MobEntry> = {}): MobEntry => ({ page: name, name, level: '5', zones: ['Befallen'], loc: [{ ns: -10, ew: 20 }], ...o })
  const givers = new Set(['Giver'])
  const kinds: [MobEntry, string | null][] = [
    [mob('Boss', { drops: ['Sword'] }), 'named'],
    [mob('Giver', { merchant: true }), 'quest'],
    [mob('Shop', { merchant: true }), 'merchant'],
    [mob('Bank', { class: 'Banker' }), 'service'],
    [mob('Trainer', { class: 'GM Warrior', drops: ['Sword'] }), 'service'],
    [mob('Guard Bob', { drops: ['Sword'] }), null],
    [mob('Townsperson'), null]
  ]
  for (const [m, kind] of kinds) assert.equal(mobMarkerKind(m, givers), kind, m.name)
  const got = packMarkers({ catalog: [...kinds.map(([m]) => m), mob('Lost', { loc: undefined, drops: ['Sword'] }), mob('Two places', { zones: ['Befallen', 'Crushbone'], drops: ['Sword'] })], voidlings: [], ports: [], givers, era: true })
  const befallen = got.zones.find((z) => z.zone === 'befallen')?.markers ?? []
  assert.deepEqual(befallen.find((m) => m.kind === 'named'), { kind: 'named', x: -20, y: 10, label: 'Boss (5)' })
  assert.equal(befallen.filter((m) => m.kind !== 'succor').length, 5)
  assert.equal(got.townsfolk, 2)
  assert.equal(got.noSpot.mobs, 3, 'the lost one, and the one in two zones once in each')
})

test('every mark can be read on a light and on a dark map ground, and the layers keep to their job', () => {
  const hex = (c: readonly number[]): string => `#${c.map((n) => n.toString(16).padStart(2, '0')).join('')}`
  // The two grounds of the default skin: mw_fg_cart.tga's parchment and wnd_bg_dark_rock.tga, averaged.
  for (const k of MARKER_KINDS) for (const ground of ['#b8ae95', '#0c0b0b']) assert.ok(contrastRatio(hex(PACK_STYLES[k].rgb), ground) >= 2.5, `${k} on ${ground}`)
  assert.equal(new Set(MARKER_KINDS.map((k) => hex(PACK_STYLES[k].rgb))).size, MARKER_KINDS.length)
  assert.deepEqual(MARKER_KINDS.filter((k) => PACK_STYLES[k].layer === 1), ['succor', 'port', 'voidling'])
})

test('the words name what was written, what was not, and what to do about it', () => {
  const r = { ok: true as const, name: PACK_FOLDER, dir: 'x', again: false, zones: 1, counts: { ...noCounts(), succor: 1, named: 1200 }, offMap: 1, noMap: 0, kept: [], failed: [] }
  assert.equal(packSummary(r), '1 zone: 1 succor point, 1,200 named mob spots.')
  assert.deepEqual(packLeftOut(r, { noSpot: { voidlings: 2, ports: 0, mobs: 1 }, townsfolk: 0 }), ['No known spot: 2 voidlings, 1 NPC.', "Outside the zone's map, or in a zone with no game map: 1 mark."])
  assert.equal(packTrouble(r), '')
  assert.match(packTrouble({ ...r, failed: ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt', 'f.txt'] }), /e\.txt and 1 more/)
  assert.match(packRefused('foreign-folder'), /did not make it/)
})

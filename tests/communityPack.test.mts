// THE IN-GAME MAP PACK (src/main/maps/communityPack.ts, writeMap.ts, src/shared/mapMarkers.ts, features/maps/packMarkers.ts):
// what lands in the files, and above all what the writer may touch. Every folder here is a temp one; the real game folder is
// never opened.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { generatePack, packRunning, runPack, safePackRequest, safePackZones } from '../src/main/maps/communityPack'
import { PACK_FOLDER, PACK_MARK_FILE, isOwnPack } from '../src/main/maps/packFolder'
import { packStatus } from '../src/main/maps/packStatus'
import { createMapLibrary, discoverPacks } from '../src/main/maps/packs'
import { parseMapText } from '../src/main/maps/parseMap'
import { formatMap, mapLabel } from '../src/main/maps/writeMap'
import { LABEL_MAX } from '../src/shared/packLabels'
import { nodeGameFileIo, scratchPathFor, stampOf, type GameFileIo } from '../src/main/macros/gameFileSend'
import { landingSpot } from '../src/main/zonePorts'
import { mapFromLoc } from '../src/shared/mapLoc'
import { noCounts, succorMarker } from '../src/shared/mapMarkers'
import { succorPointOf } from '../src/shared/succor'
import { SEAM, BASE, mark, withGame, snapshot, MARKS } from './communityPackFixture.mjs'

test('the pack reads back through the app\'s own parser: the default map kept, the marks where they were put', async () => {
  await withGame(async ({ root, pack }) => {
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(r.ok)
    assert.equal(r.zones, 2, 'a zone with no marks is written too')
    assert.deepEqual(r.counts, { ...noCounts(), zoneline: 1, succor: 1, named: 1, merchant: 2 })
    const read = (n: string, layer: 0 | 1 | 2 | 3): ReturnType<typeof parseMapText> => parseMapText(readFileSync(join(pack, n), 'latin1'), layer)
    assert.deepEqual(read('befallen.txt', 0).lines, parseMapText(BASE, 0).lines)
    const one = read('befallen_1.txt', 1)
    assert.equal(one.skipped, 0)
    assert.deepEqual(one.points[0], parseMapText(SEAM, 1).points[0], "the game's own zone line, unchanged")
    // it would stand on the seam's label, so it is a row or more away and to the left; its symbol stays on the spot (packLabels.test.mts)
    const succor = one.points[1]
    assert.deepEqual([succor.z, succor.label], [0, 'Succor'])
    assert.ok(succor.x < -35 && Math.abs(succor.y - one.points[0].y) >= 24, `clear of the seam: ${String(succor.x)}, ${String(succor.y)}`)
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
    assert.match(readFileSync(join(pack, 'befallen_1.txt'), 'latin1'), /P 5\.0000, 0\.4000/)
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

test('the writer refuses a folder whose mark it cannot read, and touches nothing in it', async () => {
  await withGame(async ({ root, maps, pack }) => {
    mkdirSync(pack)
    writeFileSync(join(pack, 'befallen.txt'), 'theirs')
    const before = snapshot(maps, '-')
    for (const markText of [null, '{}', 'not json', '{"madeBy":"someone else","version":1,"files":{}}']) {
      if (markText !== null) writeFileSync(join(pack, PACK_MARK_FILE), markText)
      const r = await generatePack([], { eqRoot: root })
      assert.deepEqual(r, { ok: false, reason: 'foreign-folder', dir: pack })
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
    assert.deepEqual([r.offMap, r.noMap, r.counts], [1, 1, { ...noCounts(), zoneline: 1 }])
  })
})

test('one run at a time: a second press is told so, and the first goes on', async () => {
  await withGame(async ({ root, pack }) => {
    const request = { zones: [], kinds: ['succor'], symbols: true, key: 'k' }
    const first = runPack(request, { eqRoot: root })
    assert.equal(packRunning(), true)
    assert.deepEqual(await runPack(request, { eqRoot: root }), { ok: false, reason: 'busy' })
    assert.equal(packRunning(), true, 'the refused one does not end the other')
    assert.equal((await first).ok, true)
    assert.equal(packRunning(), false)
    assert.ok(existsSync(join(pack, 'befallen_1.txt')))
    assert.deepEqual(await runPack({ zones: 'x' }, { eqRoot: root }), { ok: false, reason: 'bad-request' })
    assert.equal((await runPack(request, { eqRoot: '' })).ok, false)
    assert.equal(packRunning(), false, 'a run that failed is over too')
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
  assert.deepEqual(safePackRequest({ zones: [], kinds: ['succor', 'succor'], symbols: true, key: 'k' }), { zones: [], kinds: ['succor'], symbols: true, key: 'k' })
  for (const bad of [{ zones: null }, { kinds: ['boat'] }, { kinds: 'succor' }, { key: 5 }, { symbols: 'on' }, { key: 'x'.repeat(65) }]) assert.equal(safePackRequest({ zones: [], kinds: [], symbols: true, key: '', ...bad }), null)
})

test('the app does not read its own pack back as a map pack', async () => {
  await withGame(async ({ root, maps }) => {
    const ids = (): string[] => discoverPacks({ eqRoot: root }).map((p) => p.pack.id)
    const before = ids()
    await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(isOwnPack(maps, PACK_FOLDER))
    assert.deepEqual(ids(), before)
  })
})

test('the app never draws its own marks twice: not with the mark file damaged, gone or half written, nor from a copy', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const ids = (): string[] => discoverPacks({ eqRoot: root }).map((p) => p.pack.id)
    const library = createMapLibrary({ eqRoot: root })
    const before = ids()
    const twice = (when: string): void => {
      library.refresh()
      assert.deepEqual(ids(), before, when)
      const got = library.get('befallen')
      assert.ok(got.ok && !got.data.points.some((p) => /Succor|Kahaptra/.test(p.label)), when)
      assert.deepEqual([library.search('Succor'), library.search('Kahaptra', { zone: 'befallen' })], [[], []], when)
      assert.ok(library.packs().every(({ id }) => !(library.labels('befallen', { labels: id }) ?? []).some((p) => /Succor/.test(p.label))), `${when}: the zone graph's reader`)
    }
    // in the middle of a run: asked before every file lands
    let looked = 0
    const io: GameFileIo = {
      ...nodeGameFileIo,
      replace: async (p, b) => {
        await nodeGameFileIo.replace(p, b)
        if (looked++ % 3 === 0) twice(`during the run, after ${p}`)
      }
    }
    await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root, io })
    assert.ok(looked > 3)
    const markFile = join(pack, PACK_MARK_FILE)
    const good = readFileSync(markFile)
    for (const bad of ['', '{', '{}', good.subarray(0, 200)]) {
      writeFileSync(markFile, bad)
      twice(`mark file: ${bad.toString().slice(0, 10)}`)
    }
    rmSync(markFile)
    twice('no mark file')
    writeFileSync(markFile, good)
    cpSync(pack, join(maps, 'My maps'), { recursive: true })
    twice('a copy under another name')
    assert.equal(await library.refreshIfChanged(), false, 'the first look')
    writeFileSync(join(pack, 'befallen_2.txt'), '')
    assert.equal(await library.refreshIfChanged(), false, 'and what changes in it is no change to the maps')
  })
})

test('a map set a player made under that name is read like any other', async () => {
  await withGame(async ({ root, maps, pack }) => {
    mkdirSync(pack)
    writeFileSync(join(pack, 'befallen_1.txt'), `${SEAM}\r\nP 1, 1, 0, 0, 0, 0, 2, Succor\r\nP 1, 1, 0, 0, 110, 0, 1, green_on_another_layer\r\n`)
    assert.equal(isOwnPack(maps, PACK_FOLDER), false)
    assert.ok(discoverPacks({ eqRoot: root }).some((p) => p.pack.id === PACK_FOLDER.toLowerCase()))
  })
})

// ---- its own folder and nowhere else (owner, 2026-12-27: "should never overwrite the games default map") ---------------

test('every write and removal lands in the pack folder, over the whole life of a pack, and every other map stays as it was', async () => {
  await withGame(async ({ root, maps, pack }) => {
    writeFileSync(join(maps, 'brewall', 'befallen.txt'), 'L 9, 9, 9, 9, 9, 9, 0, 0, 0')
    writeFileSync(join(maps, 'brewall', 'befallen_1.txt'), '')
    const others = snapshot(maps, pack)
    const touched: string[] = []
    const watched: GameFileIo = {
      ...nodeGameFileIo,
      createNew: (p, b) => (touched.push(p), nodeGameFileIo.createNew(p, b)),
      replace: (p, b) => (touched.push(p), nodeGameFileIo.replace(p, b)),
      remove: (p) => (touched.push(p), nodeGameFileIo.remove(p))
    }
    const deps = { eqRoot: root, io: watched }
    await generatePack([{ zone: 'befallen', markers: MARKS }], deps)
    await generatePack([], deps, { kinds: [], symbols: true, key: '' })
    // names planted in the mark file: a path out of the folder, and the game's own map
    const markFile = join(pack, PACK_MARK_FILE)
    const mark = JSON.parse(readFileSync(markFile, 'utf8')) as { files: Record<string, string[]> }
    const hash = stampOf(readFileSync(join(maps, 'befallen.txt')))
    for (const name of ['../befallen.txt', '..\\befallen.txt', join(maps, 'befallen.txt'), '../brewall/befallen.txt']) mark.files[name] = [hash]
    writeFileSync(markFile, JSON.stringify(mark))
    await generatePack([{ zone: 'befallen', markers: MARKS }], deps)
    assert.ok(touched.length > 8)
    for (const p of touched) assert.equal(dirname(resolve(p)), resolve(pack), p)
    assert.deepEqual(snapshot(maps, pack), others)
  })
})

test('a file in the folder that links to a default map is left alone, and so is the map', async (t) => {
  await withGame(async ({ root, maps, pack }) => {
    await generatePack([], { eqRoot: root })
    const others = snapshot(maps, pack)
    rmSync(join(pack, 'befallen.txt'))
    try {
      symlinkSync(join(maps, 'befallen.txt'), join(pack, 'befallen.txt'), 'file')
    } catch {
      t.skip('this Windows account may not make file links')
      return
    }
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(r.ok)
    assert.deepEqual(r.kept, ['befallen.txt'])
    assert.deepEqual(snapshot(maps, pack), others)
  })
})

test('a scratch file left behind that is a hard link to a default map is replaced, never written through', async () => {
  await withGame(async ({ root, maps, pack }) => {
    await generatePack([], { eqRoot: root })
    const others = snapshot(maps, pack)
    for (const f of ['befallen_1.txt', PACK_MARK_FILE]) linkSync(join(maps, 'befallen.txt'), scratchPathFor(join(pack, f)))
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(r.ok)
    assert.deepEqual([r.kept, r.failed], [[], []])
    assert.match(readFileSync(join(pack, 'befallen_1.txt'), 'latin1'), /Succor/)
    assert.deepEqual(snapshot(maps, pack), others)
    assert.deepEqual(readdirSync(pack).filter((f) => f.endsWith('.tmp')), [])
  })
})

test('a completely empty folder is what a cut-short run leaves, and is used; with anything in it, it is somebody\'s', async () => {
  await withGame(async ({ root, pack }) => {
    mkdirSync(pack)
    assert.equal((await packStatus(root)).state, 'none')
    const r = await generatePack([], { eqRoot: root })
    assert.ok(r.ok && !r.again)
    rmSync(pack, { recursive: true })
    mkdirSync(join(pack, 'sub'), { recursive: true })
    assert.equal((await packStatus(root)).state, 'foreign')
    assert.deepEqual(await generatePack([], { eqRoot: root }), { ok: false, reason: 'foreign-folder', dir: pack })
    assert.deepEqual(readdirSync(pack), ['sub'])
  })
})

test('a mark file held for a moment does not end the run; one held for good says so', async () => {
  await withGame(async ({ root, pack }) => {
    await generatePack([], { eqRoot: root })
    const busy = Object.assign(new Error('held'), { code: 'EBUSY' })
    const held = (times: number): GameFileIo => {
      const left = { read: times, replace: times }
      const once = <T>(what: 'read' | 'replace', p: string, act: () => Promise<T>): Promise<T> => (p.endsWith(PACK_MARK_FILE) && left[what]-- > 0 ? Promise.reject(busy) : act())
      return { ...nodeGameFileIo, read: (p) => once('read', p, () => nodeGameFileIo.read(p)), replace: (p, b) => once('replace', p, () => nodeGameFileIo.replace(p, b)) }
    }
    const markers = [{ zone: 'befallen', markers: MARKS }]
    const r = await generatePack(markers, { eqRoot: root, io: held(2) })
    assert.ok(r.ok)
    assert.deepEqual([r.kept, r.failed], [[], []])
    const before = readFileSync(join(pack, 'befallen_1.txt'), 'latin1')
    assert.deepEqual(await generatePack([], { eqRoot: root, io: held(Infinity) }), { ok: false, reason: 'no-permission', dir: pack })
    assert.equal(readFileSync(join(pack, 'befallen_1.txt'), 'latin1'), before)
  })
})

test('a default map that is empty for a moment does not take the zone\'s files away', async () => {
  await withGame(async ({ root, maps, pack }) => {
    await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    const files = (): Record<string, string> => Object.fromEntries(readdirSync(pack).filter((f) => f.endsWith('.txt')).map((f) => [f, readFileSync(join(pack, f), 'latin1')]))
    const before = files()
    writeFileSync(join(maps, 'befallen.txt'), '')
    const r = await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root })
    assert.ok(r.ok)
    assert.deepEqual([r.emptyBase, r.zones, r.failed], [['befallen'], 1, []])
    assert.deepEqual(files(), before)
    writeFileSync(join(maps, 'befallen.txt'), BASE)
    const s = await packStatus(root)
    assert.notEqual(s.made?.base, s.base, 'its return shows as a change')
  })
})

test('a long shared label keeps whole names and says how many more there are', async () => {
  await withGame(async ({ root, pack }) => {
    const label = async (names: string[]): Promise<string> => {
      await generatePack([{ zone: 'befallen', markers: names.map((n) => mark('named', 5, 5, n)) }], { eqRoot: root })
      const text = parseMapText(readFileSync(join(pack, 'befallen_2.txt'), 'latin1'), 2).points[0].label
      assert.ok(text.length <= LABEL_MAX, text)
      return text
    }
    const long = (c: string): string => `${c.repeat(30)} (45)`
    assert.equal(await label(['A', 'B', 'C', 'D', 'E']), 'A_/_B_/_C_+2')
    assert.equal(await label(['a', 'b', 'c', 'd'].map(long)), `${'a'.repeat(30)}_(45)_/_${'b'.repeat(30)}_(45)_+2`)
    assert.equal(await label(['x'.repeat(200), 'y']), `${'x'.repeat(LABEL_MAX - 3)}_+1`)
  })
})

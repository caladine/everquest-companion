// DARK MAPS (src/shared/mapInk.ts): the colours of the Cartographer's second set, for the game's dark map window, and that set on
// disk. Asked by Malkil, 2026-12-28. Every folder is a temp one.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { generatePack, safePackRequest } from '../src/main/maps/communityPack'
import { PACK_FOLDER, PACK_FOLDERS, PACK_MARK_FILE, isOwnPack } from '../src/main/maps/packFolder'
import { packStatuses } from '../src/main/maps/packStatus'
import { discoverPacks } from '../src/main/maps/packs'
import { parseMapText, type MapParseResult } from '../src/main/maps/parseMap'
import { PACK_DARK_KEY, loadPackLook, resetPackChoices, savePackLook, undoPackMix } from '../src/renderer/src/features/maps/packChoices'
import { MAP_GROUND, wallsFor } from '../src/renderer/src/features/maps/packPreviewData'
import { packOther } from '../src/renderer/src/features/maps/packWords'
import { DARK_GROUND, darkInk, inkRun, type Ink } from '../src/shared/mapInk'
import { DEFAULT_KINDS, MARKER_KINDS, PACK_STYLES } from '../src/shared/mapMarkers'
import { contrastRatio } from '../src/shared/quests/questLegend'
import { MARKS, snapshot, withGame } from './communityPackFixture.mjs'

const hex = (rgb: readonly number[]): string => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`
const onDark = (ink: Ink): number => contrastRatio(hex(ink), hex(DARK_GROUND))
const far = (a: Ink, b: Ink): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** The colours the game's default maps draw most, lines and labels (2026-12-28): black, grays, browns, water, lava, zone lines. */
const REAL: readonly Ink[] = [
  [0, 0, 0], [20, 20, 20], [64, 64, 64], [128, 128, 128], [153, 153, 153], [240, 240, 240], [255, 255, 255], [100, 50, 0], [127, 64, 0], [160, 120, 60], [162, 103, 56],
  [150, 100, 0], [96, 43, 0], [0, 0, 255], [0, 0, 127], [150, 255, 255], [0, 240, 240], [255, 0, 0], [127, 0, 0], [255, 0, 123], [255, 73, 0], [255, 215, 0], [240, 127, 0],
  [85, 184, 20], [0, 127, 0], [0, 66, 0], [0, 240, 0], [150, 0, 200], [127, 0, 109], [152, 113, 255], [46, 119, 188], [19, 33, 0], [19, 39, 106]
]

const hueOf = ([r, g, b]: Ink): number => Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b)

test('on the dark ground every map colour reads, black too, and a wall on another floor still shows', () => {
  for (const ink of [...REAL, ...MARKER_KINDS.map((k) => PACK_STYLES[k].rgb)]) assert.ok(onDark(darkInk(ink)) >= 4.5, `${ink.join()} becomes ${darkInk(ink).join()}: ${onDark(darkInk(ink)).toFixed(2)}`)
  assert.ok(onDark([0, 0, 0]) < 1.2 && onDark(darkInk([0, 0, 0])) >= 7)
  // a line on another floor is blended to about a sixth of itself by the game's height filter
  const faded = darkInk([0, 0, 0]).map((v, i) => Math.round(DARK_GROUND[i] + 0.17 * (v - DARK_GROUND[i])))
  assert.ok(contrastRatio(hex(faded), hex(DARK_GROUND)) >= 1.25)
})

test('no colour anywhere in the space stays unreadable or falls out of range', () => {
  for (let r = 0; r <= 255; r += 17) for (let g = 0; g <= 255; g += 17) for (let b = 0; b <= 255; b += 17) {
    const ink = darkInk([r, g, b])
    assert.ok(ink.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), `${String([r, g, b])}`)
    assert.ok(onDark(ink) >= 4.5, `${String([r, g, b])} becomes ${ink.join()}: ${onDark(ink).toFixed(2)}`)
  }
})

test('the grays that shade height keep their order, and all of them stay apart', () => {
  const grays = [0, 32, 64, 96, 128, 160, 192, 224, 255].map((v) => darkInk([v, v, v]))
  for (const [r, g, b] of grays) assert.ok(r === g && g === b, 'a gray stays gray')
  for (let i = 1; i < grays.length; i += 1) assert.ok(grays[i][0] - grays[i - 1][0] >= 6, grays.join(' '))
})

test('a hue is kept, bright colours are left alone, and different colours stay different', () => {
  for (const ink of REAL) {
    if (Math.max(...ink) - Math.min(...ink) < 60) continue
    const turn = Math.abs(hueOf(ink) - hueOf(darkInk(ink)))
    assert.ok(Math.min(turn, 2 * Math.PI - turn) < 0.6, `${ink.join()} becomes ${darkInk(ink).join()}`)
  }
  for (const ink of [[255, 215, 0], [0, 240, 0], [0, 240, 240], [150, 255, 255], [255, 255, 255]] as const) assert.deepEqual(darkInk(ink), ink)
  for (const [i, a] of REAL.entries()) for (const b of REAL.slice(i + 1)) if (far(a, b) > 25) assert.ok(far(darkInk(a), darkInk(b)) >= 5, `${a.join()} and ${b.join()}: ${darkInk(a).join()} and ${darkInk(b).join()}`)
  const [water, lava, wall, line] = ([[0, 0, 255], [255, 0, 0], [0, 0, 0], [150, 0, 200]] as const).map(darkInk)
  for (const [a, b] of [[water, lava], [water, wall], [lava, wall], [line, water], [line, wall], [line, lava]]) assert.ok(far(a, b) > 90, `${a.join()} and ${b.join()}`)
})

test('a run of colours is the same colours one by one, and the light set gets back what it gave', () => {
  const run = [0, 0, 0, 100, 50, 0, 0, 0, 0]
  assert.equal(inkRun(run, 'light'), run)
  assert.deepEqual(inkRun(run, 'dark'), [darkInk([0, 0, 0]), darkInk([100, 50, 0]), darkInk([0, 0, 0])].flat())
  assert.equal(MAP_GROUND.dark, hex(DARK_GROUND), 'the preview stands on the measured ground')
})

// ---- the set on disk -----------------------------------------------------------------------------------

const DARK = { kinds: [...DEFAULT_KINDS], symbols: true, key: 'k', look: 'dark' } as const
const LIGHT = { ...DARK, look: 'light' } as const
const read = (dir: string, zone: string): MapParseResult[] => (['', '_1', '_2', '_3'] as const).map((n, i) => parseMapText(readFileSync(join(dir, `${zone}${n}.txt`), 'latin1'), i as 0 | 1 | 2 | 3))

test('the dark set is the light one in other colours, in a folder of its own, and neither run touches the other', async () => {
  await withGame(async ({ root, maps, pack }) => {
    const zones = [{ zone: 'befallen', markers: MARKS }]
    const dark = join(maps, PACK_FOLDERS.dark)
    const { look: _look, ...before } = LIGHT
    assert.ok((await generatePack(zones, { eqRoot: root, now: () => 1 }, before)).ok)
    const light = snapshot(maps, dark)
    const r = await generatePack(zones, { eqRoot: root, now: () => 1 }, DARK)
    assert.ok(r.ok && r.name === 'Community-Edition-Dark' && r.dir === dark && !r.again)
    assert.deepEqual(snapshot(maps, dark), light, "the light set, the game's maps and the other sets stay as they were")
    const [a, b] = [read(pack, 'befallen'), read(dark, 'befallen')]
    for (const layer of [0, 1, 2, 3]) {
      assert.deepEqual(b[layer].lines, { ...a[layer].lines, rgb: inkRun(a[layer].lines.rgb, 'dark') }, 'walls and symbols')
      assert.deepEqual(b[layer].points, a[layer].points.map((p) => { const [red, g, blue] = darkInk([p.r, p.g, p.b]); return { ...p, r: red, g, b: blue } }), 'labels')
    }
    assert.ok(b[1].points.length > 1 && b[1].lines.count > 0)
    assert.ok((await generatePack(zones, { eqRoot: root, now: () => 1 }, LIGHT)).ok)
    assert.deepEqual(snapshot(maps, dark), light, 'a light run writes what it always did')
    const both = await packStatuses(root)
    assert.deepEqual([both.light.state, both.light.name, both.dark.state, both.dark.name], ['ours', PACK_FOLDER, 'ours', PACK_FOLDERS.dark])
    rmSync(dark, { recursive: true })
    const after = await packStatuses(root)
    assert.deepEqual([after.light.state, after.dark.state], ['ours', 'none'])
  })
})

test('the app reads neither set back, nor the dark one with its mark file gone, nor a renamed copy', async () => {
  await withGame(async ({ root, maps }) => {
    const ids = (): string[] => discoverPacks({ eqRoot: root }).map((p) => p.pack.id)
    const before = ids()
    const dark = join(maps, PACK_FOLDERS.dark)
    for (const want of [LIGHT, DARK]) await generatePack([{ zone: 'befallen', markers: MARKS }], { eqRoot: root }, want)
    assert.deepEqual(ids(), before)
    rmSync(join(dark, PACK_MARK_FILE))
    assert.ok(isOwnPack(maps, PACK_FOLDERS.dark))
    assert.deepEqual(ids(), before, 'known by its own colours')
    renameSync(join(maps, PACK_FOLDER), join(maps, 'My-Copy'))
    assert.deepEqual(ids(), before)
  })
})

test('a request names a look the app has, and one that names none is the light set', () => {
  const base = { zones: [], kinds: [], symbols: true, key: '' }
  assert.deepEqual([safePackRequest(base)?.look, safePackRequest({ ...base, look: 'light' })?.look], [undefined, undefined])
  assert.equal(safePackRequest({ ...base, look: 'dark' })?.look, 'dark')
  for (const look of ['Dark', '../x', 1, null]) assert.equal(safePackRequest({ ...base, look }), null)
})

// ---- the page ---------------------------------------------------------------------------------------------

test('the choice of set is light until picked, is kept, and no starting point or Undo moves it', () => {
  const kept = new Map<string, string>()
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  try {
    assert.equal(loadPackLook(), 'light')
    savePackLook('dark')
    assert.deepEqual([...kept], [[PACK_DARK_KEY, '1']])
    resetPackChoices()
    undoPackMix()
    assert.equal(loadPackLook(), 'dark')
    savePackLook('light')
    assert.equal(kept.has(PACK_DARK_KEY), false)
  } finally {
    if (real === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
    else Object.defineProperty(globalThis, 'localStorage', real)
  }
})

test('the preview draws the walls the set writes, and the page tells of the other set', async () => {
  const lines = { coords: new Float32Array(6), palette: Uint8Array.from([0, 0, 0, 0, 0, 255]), colorIndex: new Uint8Array(1), layer: new Uint8Array(1), count: 1 }
  assert.equal(wallsFor(lines, 'light'), lines)
  assert.deepEqual([...wallsFor(lines, 'dark').palette], [...darkInk([0, 0, 0]), ...darkInk([0, 0, 255])])
  await withGame(async ({ root }) => {
    await generatePack([], { eqRoot: root }, LIGHT)
    const { light, dark } = await packStatuses(root)
    assert.equal(packOther(null, 'light', ''), '')
    assert.equal(packOther(dark, 'light', ''), '', 'not in game: nothing to say')
    assert.equal(packOther(light, 'dark', ''), 'The light maps are in game too, as Community-Edition.')
    assert.match(packOther(light, 'dark', 'old'), /out of date: pick Light to regenerate them\.$/)
  })
})

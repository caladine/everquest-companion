// tests/packLabels.test.mts — the one drawing the in-game map pack's writer and the Cartographer's preview share
// (shared/packLabels.ts): the files read back as exactly what the preview is given, and labels make room without a mark moving.

import test from 'node:test'
import assert from 'node:assert/strict'
import { packTexts } from '../src/main/maps/communityPack'
import { computeBounds, parseMapText } from '../src/main/maps/parseMap'
import { PACK_STYLES, symbolReach, type MapMarker } from '../src/shared/mapMarkers'
import { packDrawing, type PackLabel } from '../src/shared/packLabels'
import { BASE, SEAM, mark } from './communityPackFixture.mjs'

const parts = [parseMapText(BASE, 0), parseMapText(`${SEAM}\r\n`, 1)]
const theirs = parts.flatMap((p) => p.points)
const bounds = computeBounds(parts)
const CROWD: MapMarker[] = [
  mark('succor', -35, 75, 'Succor'),
  mark('voidling', -30, 80, 'Voidling'),
  mark('quest', 100, 500, 'Brother Balatin (quest)'),
  mark('quest', 105, 503, 'Baldric Slezaf (quest)'),
  mark('quest', 95, 497, 'Klok (quest)'),
  mark('pick', 110, 505, 'Picked'),
  mark('named', 100, 500, 'Boss (22)')
]
/** The size of the symbols in CROWD's zone: as the drawing itself shows it. */
const crowdReach = 4
const ours = (labels: readonly PackLabel[]): PackLabel[] => labels.filter((p) => p.at !== undefined)

test('the files the pack writes are the drawing the preview shows, label for label and line for line', () => {
  for (const [zoneLines, symbols] of [[true, true], [true, false], [false, true], [false, false]]) {
    const opts = { zoneLines, bounds: symbols ? bounds : undefined }
    const { labels, lines } = packDrawing(theirs, CROWD, opts)
    packTexts(parts, CROWD, opts).forEach((text, i) => {
      const layer = i as 0 | 1 | 2 | 3
      const got = parseMapText(text, layer)
      const near = (n: number): string => n.toFixed(4)
      const words = (p: { x: number; y: number; z: number; size: number; label: string }): string => [near(p.x), near(p.y), near(p.z), p.size, p.label].join()
      assert.deepEqual(got.points.map(words), labels.filter((p) => p.layer === layer).map(words))
      const walls = parts.find((p) => p.layer === layer)?.lines
      assert.deepEqual(got.lines.coords.map(near), [...(walls?.coords ?? []), ...lines[layer].coords].map(near))
      assert.deepEqual(got.lines.rgb, [...(walls?.rgb ?? []), ...lines[layer].rgb])
    })
  }
})

test('labels that would run into each other stand on rows of their own; the game\'s own never moves', () => {
  const { labels } = packDrawing(theirs, CROWD, { zoneLines: true, bounds })
  assert.deepEqual([labels[0].x, labels[0].y], [theirs[0].x, theirs[0].y])
  const unit = 1000 / 640
  const mine = [labels[0], ...ours(labels)]
  for (const [i, a] of mine.entries())
    for (const b of mine.slice(i + 1)) if (Math.abs(a.x - b.x) < 60) assert.ok(Math.abs(a.y - b.y) >= 10 * unit, `${a.label} and ${b.label}`)
})

test('a mark\'s place never moves: a symbol stays centred on it, and a label that stood aside leads back to it', () => {
  const { labels, lines } = packDrawing(theirs, CROWD, { zoneLines: true, bounds })
  assert.equal(symbolReach(bounds), crowdReach)
  const moved = ours(labels).filter((p) => p.at !== undefined && Math.abs(p.y - p.at.y) > 2 * crowdReach)
  assert.ok(moved.length >= 3)
  for (const p of moved) {
    const at = p.at
    assert.ok(at !== undefined && CROWD.some((m) => m.x === at.x && m.y === at.y))
    const { coords, count } = lines[p.layer]
    const ends = Array.from({ length: count }, (_, i) => coords.slice(i * 6, i * 6 + 6)).filter((c) => c[3] === p.x && c[4] === p.y)
    assert.equal(ends.length, 1, `${p.label} has one line to it`)
    const from = Math.hypot(ends[0][0] - at.x, ends[0][1] - at.y)
    assert.ok(PACK_STYLES[p.kinds[0]].shape === undefined ? from === 0 : from <= crowdReach + 1e-9, p.label)
    const [side, up] = [Math.abs(p.x - at.x), Math.abs(p.y - at.y)]
    assert.ok(side > 0.2 * up && side < up, `${p.label} leans, and still stands above or below more than beside`)
  }
})

/** The lines from a mark to its label, each as its two ends. */
const leads = (labels: readonly PackLabel[]): [number, number, number, number][] =>
  ours(labels).flatMap((p) => (p.at === undefined || p.x === p.at.x ? [] : [[p.at.x, p.at.y, p.x, p.y]]))
const cross = (a: readonly number[], b: readonly number[]): boolean => {
  const side = ([x1, y1, x2, y2]: readonly number[], x: number, y: number): number => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
  return side(a, b[0], b[1]) * side(a, b[2], b[3]) < 0 && side(b, a[0], a[1]) * side(b, a[2], a[3]) < 0
}

test('a label with nothing in its way stays over its mark, with no line', () => {
  const { labels, lines } = packDrawing([], [mark('named', 100, 500, 'Alone (1)')], { zoneLines: true, bounds })
  assert.deepEqual([labels[0].x, labels[0].y, lines[2].count], [100, 500, 0])
})

test('labels of one spot or one column fan out, and a label leans away from a neighbour', () => {
  const kinds = ['voidling', 'named', 'quest'] as const
  for (const step of [0, 4]) {
    const { labels } = packDrawing([], kinds.map((k, i) => mark(k, 100, 500 + i * step, `Somebody ${String(i)}`)), { zoneLines: true, bounds })
    const sides = leads(labels).map(([x, , to]) => Math.sign(to - x))
    assert.deepEqual([...sides].sort((a, b) => a - b), [-1, 1], `step ${String(step)}`)
  }
  for (const dx of [-12, 12]) {
    const { labels } = packDrawing([], [mark('named', 100 + dx, 500, 'First (1)'), mark('named', 100, 500, 'Second (2)')], { zoneLines: true, bounds })
    assert.deepEqual(leads(labels).map(([x, , to]) => [x, Math.sign(to - x)]), [[100, -Math.sign(dx)]])
  }
})

test('in a crowd no two lines cross, none is longer than six rows, none leads off the side of the map, and a second run is the same', () => {
  const crowd = Array.from({ length: 60 }, (_, i) => mark(i % 2 === 0 ? 'quest' : 'named', bounds.maxX - ((i * 37) % 90), 500 + ((i * 53) % 80), `Mob ${String(i)}`))
  const drawing = packDrawing(theirs, crowd, { zoneLines: true, bounds })
  const all = leads(drawing.labels)
  assert.ok(all.length >= 10, String(all.length))
  const row = (12 * 1.15 * Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY)) / 640
  for (const [i, a] of all.entries()) {
    assert.ok(Math.hypot(a[2] - a[0], a[3] - a[1]) <= 6 * row + 1e-9)
    assert.ok(a[2] >= bounds.minX && a[2] <= bounds.maxX)
    for (const b of all.slice(i + 1)) assert.ok(!cross(a, b), `${a.join()} and ${b.join()}`)
  }
  assert.deepEqual(packDrawing(theirs, crowd, { zoneLines: true, bounds }), drawing)
})

/** Where a label's words stand on a map 1000 units long, seen whole: a little under what the drawing leaves for them. */
const wordsOf = (p: PackLabel, unit = 1000 / 640): { x0: number; x1: number; y0: number; y1: number } => {
  const px = { 1: 10, 2: 12, 3: 14 }[p.size]
  const [half, mid] = [p.label.length * px * 0.27 * unit, p.y - 1.15 * px * unit]
  return { x0: p.x - half, x1: p.x + half, y0: mid - 0.54 * px * unit, y1: mid + 0.54 * px * unit }
}
/** The pairs of names that run into each other, at `zoom` times the whole zone. */
function collisions(labels: readonly PackLabel[], zoom = 1): string[] {
  const all = labels.map((p) => ({ label: p.label, ...wordsOf(p, 1000 / 640 / zoom) }))
  return all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 ? [`${a.label} / ${b.label}`] : [])))
}
/** Every label on its own mark. */
const atHome = (labels: readonly PackLabel[]): PackLabel[] => labels.map((p) => ({ ...p, ...p.at }))
const TOWN_KINDS = ['merchant', 'quest', 'guildmaster', 'banker', 'named'] as const
const town = (n: number, side: number): MapMarker[] =>
  Array.from({ length: n }, (_, i) => mark(TOWN_KINDS[i % 5], 100 + ((i * 37) % side), 500 + ((i * 53) % side), `Trader ${String(i)}`))

test('a small crowd that fits has no name over another, zoomed out or in', () => {
  const crowd = town(12, 60)
  const { labels } = packDrawing([], crowd, { zoneLines: true, bounds })
  assert.ok(collisions(atHome(labels)).length > 20, 'a crowd, left alone')
  for (const zoom of [1, 2, 4]) assert.deepEqual(collisions(labels, zoom), [], `zoom ${String(zoom)}`)
})

test('a town with more names than room keeps every name, and far fewer run into each other', () => {
  const crowd = town(90, 150)
  const { labels, lines } = packDrawing(theirs, crowd, { zoneLines: true, bounds })
  const mine = ours(labels)
  assert.deepEqual(mine.flatMap((p) => p.names ?? []).sort(), crowd.map((m) => m.label).sort())
  assert.ok(mine.every((p) => crowd.some((m) => m.x === p.at?.x && m.y === p.at.y)), 'each on its own mark')
  assert.ok(collisions(mine).length < collisions(atHome(mine)).length / 3, `${String(collisions(mine).length)} of ${String(collisions(atHome(mine)).length)}`)
  const all = leads(labels)
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(!cross(a, b), `${a.join()} and ${b.join()}`)
  // the dark set is the same drawing in other colours
  const dark = packDrawing(theirs, crowd, { zoneLines: true, bounds, look: 'dark' })
  assert.deepEqual(dark.labels.map(({ x, y, label }) => [x, y, label]), labels.map(({ x, y, label }) => [x, y, label]))
  assert.deepEqual(([1, 2, 3] as const).map((l) => dark.lines[l].coords), ([1, 2, 3] as const).map((l) => lines[l].coords))
})

test('no two lines lie on each other: an end is never on another line', () => {
  const all = leads(packDrawing(theirs, town(60, 120), { zoneLines: true, bounds }).labels)
  assert.ok(all.length > 20)
  const off = ([x1, y1, x2, y2]: readonly number[], x: number, y: number): number => {
    const [dx, dy] = [x2 - x1, y2 - y1]
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x1 + t * dx - x, y1 + t * dy - y)
  }
  for (const [i, a] of all.entries()) for (const [j, b] of all.entries()) if (i !== j) assert.ok(off(a, b[2], b[3]) >= 1000 / 640, `${a.join()} and ${b.join()}`)
})

test('with symbols off nothing is drawn, so every label stands on its own spot', () => {
  const { labels, lines } = packDrawing(theirs, CROWD, { zoneLines: true, bounds: undefined })
  assert.ok(ours(labels).every((p) => p.x === p.at?.x && p.y === p.at.y))
  assert.ok(Object.values(lines).every((l) => l.count === 0))
})

test('bankers in one bank share one coin, each on its own spot and with its own name clear of it', () => {
  const reach = symbolReach(bounds)
  const bank = [mark('banker', 100, 500, 'Ann (Banker)'), mark('banker', 100 + reach, 500, 'Bob (Banker)'), mark('banker', 100, 500 + 1.5 * reach, 'Cy (Banker)'), mark('banker', 100, 800, 'Far (Banker)')]
  const { labels, lines } = packDrawing(theirs, bank, { zoneLines: true, bounds })
  const coin = (PACK_STYLES.banker.shape ?? []).reduce((n, s) => n + s.length - 1, 0)
  const { coords, count } = lines[1]
  const near = (x: number, y: number): number => Array.from({ length: count }, (_, i) => coords.slice(i * 6, i * 6 + 6)).filter((c) => [0, 3].every((o) => Math.hypot(c[o] - x, c[o + 1] - y) <= reach + 1e-9)).length
  assert.ok(near(100, 500) >= coin && near(100, 800) === coin)
  assert.ok(count < 3 * coin, `${String(count)} lines: two coins, and crosses with a line for the others`)
  const unit = 1000 / 640
  const words = (p: PackLabel): { x0: number; x1: number; y0: number; y1: number } => ({ x0: p.x - 3.3 * p.label.length * unit, x1: p.x + 3.3 * p.label.length * unit, y0: p.y - 20 * unit, y1: p.y - 8 * unit })
  for (const p of ours(labels)) {
    assert.ok(bank.some((m) => m.x === p.at?.x && m.y === p.at.y))
    const w = words(p)
    for (const c of [bank[0], bank[3]]) assert.ok(w.x1 < c.x || w.x0 > c.x || w.y1 <= c.y || w.y0 >= c.y, `${p.label} is clear of the coin`)
  }
})

test('two of any other kind that close keep a symbol each', () => {
  const { lines } = packDrawing(theirs, [mark('pick', 100, 500, 'A'), mark('pick', 105, 520, 'B')], { zoneLines: true, bounds })
  assert.ok(lines[1].count >= 6)
})

test('a symbol takes less than half the way to its neighbour, and shows still in a long zone', () => {
  const long = { ...bounds, minX: 0, maxX: 10_000, minY: 0, maxY: 100 }
  const wide = (markers: MapMarker[]): number => {
    const { coords } = packDrawing([], markers, { zoneLines: true, bounds: long }).lines[1]
    return Math.max(...coords.filter((_, i) => i % 3 === 0)) - 5000
  }
  assert.ok(Math.abs(wide([mark('parcel', 5000, 50, 'A')]) - 0.83 * 120) < 1e-6, 'alone: its full share')
  assert.ok(Math.abs(wide([mark('parcel', 5000, 50, 'A'), mark('merchant', 4800, 50, 'B')]) - 0.83 * 80) < 1e-6)
  assert.ok(Math.abs(wide([mark('parcel', 5000, 50, 'A'), mark('merchant', 4990, 50, 'B')]) - 0.83 * 40) < 1e-6, 'never under a third')
})

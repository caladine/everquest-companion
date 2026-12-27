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
  const reach = symbolReach(bounds)
  const moved = ours(labels).filter((p) => p.y !== p.at?.y)
  assert.ok(moved.length >= 3)
  for (const p of moved) {
    const at = p.at
    assert.ok(at !== undefined && CROWD.some((m) => m.x === at.x && m.y === at.y))
    const { coords, count } = lines[p.layer]
    const ends = Array.from({ length: count }, (_, i) => coords.slice(i * 6, i * 6 + 6)).filter((c) => c[3] === p.x && c[4] === p.y)
    assert.equal(ends.length, 1, `${p.label} has one line to it`)
    const from = Math.hypot(ends[0][0] - at.x, ends[0][1] - at.y)
    assert.ok(PACK_STYLES[p.kinds[0]].shape === undefined ? from === 0 : from <= reach + 1e-9, p.label)
  }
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
  const { coords, count } = lines[3]
  const near = (x: number, y: number): number => Array.from({ length: count }, (_, i) => coords.slice(i * 6, i * 6 + 6)).filter((c) => [0, 3].every((o) => Math.hypot(c[o] - x, c[o + 1] - y) <= reach + 1e-9)).length
  assert.ok(near(100, 500) >= coin && near(100, 800) === coin)
  assert.ok(count < 3 * coin, `${String(count)} lines: two coins, and crosses with a line for the others`)
  const unit = 1000 / 640
  for (const p of ours(labels)) {
    assert.ok(bank.some((m) => m.x === p.at?.x && m.y === p.at.y))
    for (const c of [bank[0], bank[3]]) if (p.at?.x !== c.x || p.at.y !== c.y) assert.ok(p.x - 4 * unit > c.x + 0.8 * reach || Math.abs(p.y - c.y) >= 0.8 * reach, `${p.label} is clear of the coin`)
  }
})

test('two of any other kind that close keep a symbol each', () => {
  const { lines } = packDrawing(theirs, [mark('pick', 100, 500, 'A'), mark('pick', 105, 520, 'B')], { zoneLines: true, bounds })
  assert.ok(lines[1].count >= 6)
})

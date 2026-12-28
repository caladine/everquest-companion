// The Merchant > Parcels window, read and put to the Auction House ledger (owner, 2026-12-18: "also if someone shows the
// auction window it will help us with items sold when offline"). shared/parcelsWindow.ts parses the rows,
// shared/auctionParcels.ts names the sales made while away, main/shot/parcelsShot.ts reads a picture. The rows here are
// made up in the window's own shapes (no player's trades): a money row's Qty cut, a `+N` item, an `xN` count, cut names.
// The picture check draws a window with the game's own font (GDI Arial), so it runs on Windows and skips elsewhere.

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import type { AhRow, AuctionHouseSnap } from '../src/shared/auctionHouse'
import { ledgerLines } from '../src/shared/auctionLedger'
import { mergeParcelReads, parseParcelReads, withParcels, SLACK_MS } from '../src/shared/auctionParcels'
import { logPrices } from '../src/shared/itemPrice'
import { looksLikeParcelsWindow, parcelCellsOf, parcelKey, parcelRowOf, parcelRowsOf, sentOf, soldOf, type ParcelRow } from '../src/shared/parcelsWindow'
import { isParcelsWord, readCapture } from '../src/main/shot/captureRead.ts'
import { arialAtlas, type FontAtlas } from '../src/main/shot/fontAtlas.ts'
import { readFont } from '../src/main/shot/fontReader.ts'
import { stopOcr } from '../src/main/shot/ocr.ts'
import { lineText, readParcelsShot } from '../src/main/shot/parcelsShot.ts'
import { levelBars, type Rgba } from '../src/main/shot/pixels.ts'
import type { ShotReaders } from '../src/main/shot/readItemShot.ts'
import { readPopupLines } from '../src/main/shot/popupLines.ts'
import { readPng } from './shotPng.mts'

after(() => stopOcr())

const row = (name: string, qty: string, sent: string, note: string): ParcelRow => {
  const r = parcelRowOf({ name, qty, from: 'Auction Ho', sent, note })
  assert.ok(r !== null, `a row: ${name}`)
  return r
}

// ---- the rows ----

test('a money row: the amount from the name, not the cut Qty; the sold item and count from the Note', () => {
  const r = row('Money (2471p)', '247', 'Thu Dec 17 12:08:16 2026', 'Sold Spell: Imaginary Bolt x1')
  assert.deepEqual(
    { kind: r.kind, plat: r.plat, item: r.item, count: r.count, qty: r.qty, day: r.day, at: r.at },
    { kind: 'sold', plat: 2471, item: 'Spell: Imaginary Bolt', count: 1, qty: 247, day: '2026-12-17', at: '12:08:16' }
  )
  assert.equal(r.ts, sentOf('Thu Dec 17 12:08:16 2026')?.ts)
})

test('a +N item and an xN count in the Note; OCR’s `I` for 1 in Qty', () => {
  const r = row('Money (1904p)', 'I90', 'Wed Dec 16 05:52:55 2026', "Sold Fictional Blade +2 x3")
  assert.deepEqual({ plat: r.plat, item: r.item, count: r.count, qty: r.qty }, { plat: 1904, item: 'Fictional Blade +2', count: 3, qty: 190 })
})

test('a Purchased row: the item is the name as the column cut it, the count its Qty', () => {
  const r = row('Spell: Pretend Wa', '3', 'Thu Dec 17 19:08:28 2026', 'Purchased')
  assert.deepEqual({ kind: r.kind, item: r.item, count: r.count, plat: r.plat }, { kind: 'bought', item: 'Spell: Pretend Wa', count: 3, plat: undefined })
})

test('OCR’s `spelt` and icon junk come off the name; another parcel is `other`; no date is no row', () => {
  assert.equal(row('# spelt Pretend Ward', '1', 'Thu Dec 17 19:07:26 2026', 'Purchased').item, 'Spell: Pretend Ward')
  assert.equal(row('Made Up Gem', '1', 'Thu Dec 17 19:07:26 2026', 'For you!').kind, 'other')
  assert.equal(parcelRowOf({ name: 'Item Name', qty: 'Qty', from: 'From', sent: 'Sent', note: 'Note' }), null)
})

test('a read line splits into its cells: the weekday glued to From, a cut Qty, the scrollbar’s junk at the end', () => {
  assert.deepEqual(parcelCellsOf("oney (7155p) '71 Auction HoThu Dec 17 05:52:55 2026 Sold Spell: Imaginary Bolt x1 t"), {
    name: 'oney (7155p)',
    qty: "'71",
    from: 'Auction Ho',
    sent: 'Dec 17 05:52:55 2026',
    note: 'Sold Spell: Imaginary Bolt x1'
  })
  assert.deepEqual(parcelCellsOf('Spell: Pretend Wa 3 Auction HoThu Dec 17 19:08:28 2026 Purchased :'), {
    name: 'Spell: Pretend Wa',
    qty: '3',
    from: 'Auction Ho',
    sent: 'Dec 17 19:08:28 2026',
    note: 'Purchased'
  })
  assert.equal(parcelCellsOf('Item Name Qty From Sent Note'), null)
})

test('a count OCR glued to its item is still the count; a Note with none sold one', () => {
  assert.deepEqual(soldOf('Sold Fruitx158'), { item: 'Fruit', count: 158 })
  assert.deepEqual(soldOf('Sold Pretend Box x2'), { item: 'Pretend Box', count: 2 })
  assert.deepEqual(soldOf('Sold Pretend Box'), { item: 'Pretend Box', count: 1 })
})

test('the scrollbar’s arrow read as a digit is not part of the Note; a digit split from its number is kept', () => {
  const word = (text: string, x: number, w: number): { text: string; box: { x: number; y: number; w: number; h: number } } => ({ text, box: { x, y: 0, w, h: 17 } })
  assert.equal(lineText({ text: 'Fruit x158 1', words: [word('Fruit', 610, 40), word('x158', 656, 38), word('1', 896, 10)] }), 'Fruit x158')
  assert.equal(lineText({ text: 'Fruit x15 8', words: [word('Fruit', 610, 40), word('x15', 656, 28), word('8', 687, 8)] }), 'Fruit x15 8')
})

test('the window is told by its header or its count line; rows are read only under one', () => {
  const lines = ['Purchase/Sell Auction House Recover Parcels [ 2 ]', 'Total Parcel Count: 2', 'Item Name Qty From Sent Note', 'oney (95p) 95 Auction HoThu Dec 17 05:52:55 2026 Sold Made Up Gem x1']
  assert.ok(looksLikeParcelsWindow(lines))
  assert.equal(parcelRowsOf(lines).length, 1)
  assert.deepEqual(parcelRowsOf(lines.slice(3)), [])
  assert.ok(isParcelsWord('Parcels [21]') && isParcelsWord('Parceis') && !isParcelsWord('Recover'))
})

// ---- the ledger ----

const at = (stamp: string): Pick<AhRow, 'ts' | 'day' | 'at'> => {
  const s = sentOf(stamp)
  assert.ok(s !== null)
  return s
}
const snap = (rows: AhRow[]): AuctionHouseSnap => ({ rows, merchant: [], listed: 0 })
/** A sale made while away: its pickup, its money, no item (the engine's row). */
const pickup = (stamp: string, net: number): AhRow => ({ ...at(stamp), kind: 'sale', net, paid: at(stamp).ts })

test('a read sale names the away sale of its money picked up after it, and keeps the pickup as paid', () => {
  const ah = snap([pickup('Thu Dec 17 16:51:45 2026', 380), pickup('Thu Dec 17 16:51:46 2026', 475)])
  const p = row('Money (475p)', '475', 'Thu Dec 17 15:29:12 2026', 'Sold Made Up Silk x1')
  const out = withParcels(ah, [p])
  const named = out?.rows.find((r) => r.net === 475)
  assert.deepEqual(
    { item: named?.item, tier: named?.tier, count: named?.count, gross: named?.gross, day: named?.day, at: named?.at, paid: named?.paid, parcels: named?.parcels },
    { item: 'Made Up Silk', tier: 0, count: 1, gross: 500, day: '2026-12-17', at: '15:29:12', paid: at('Thu Dec 17 16:51:46 2026').ts, parcels: 'named' }
  )
  assert.equal(out?.rows.find((r) => r.net === 380)?.item, undefined, 'the 380p sale stays unnamed')
  assert.equal(out?.rows.length, 2, 'nothing added')
})

test('a +N sale is named with its tier, and the Inventory tab’s Bazaar price gains it', () => {
  const ah = snap([pickup('Thu Dec 17 16:51:45 2026', 1900)])
  const out = withParcels(ah, [row('Money (1900p)', '190', 'Thu Dec 17 12:30:17 2026', 'Sold Fictional Blade +1 x1')])
  assert.deepEqual(logPrices(out).sales.get('fictional blade +1'), [{ day: '2026-12-17', at: '12:30:17', each: 2000, count: 1 }])
  const line = ledgerLines(out, null)[0]
  assert.deepEqual({ item: line.item, tier: line.tier, away: line.away, parcels: line.parcels }, { item: 'Fictional Blade', tier: 1, away: false, parcels: 'named' })
})

test('a pickup before the sale is not its money; with none after, the sale is added from the window, waiting', () => {
  const early = pickup('Thu Dec 17 10:00:00 2026', 380)
  const p = row('Money (380p)', '380', 'Thu Dec 17 11:25:40 2026', 'Sold Spell: Imaginary Bolt x1')
  const out = withParcels(snap([early]), [p])
  assert.equal(out?.rows.length, 2)
  assert.equal(out?.rows[0].item, undefined, 'the earlier pickup stays unnamed')
  const add = out?.rows[1]
  assert.deepEqual({ kind: add?.kind, item: add?.item, net: add?.net, gross: add?.gross, paid: add?.paid, parcels: add?.parcels }, { kind: 'sale', item: 'Spell: Imaginary Bolt', net: 380, gross: 400, paid: undefined, parcels: 'added' })
  // Within the slack of the two clocks, it is the money.
  const close = pickup('Thu Dec 17 11:22:00 2026', 380)
  assert.ok(at('Thu Dec 17 11:25:40 2026').ts - close.ts < SLACK_MS)
  assert.equal(withParcels(snap([close]), [p])?.rows[0].parcels, 'named')
})

test('a different amount names nothing, and a sale the log printed itself is left as it is', () => {
  const p = row('Money (95p)', '95', 'Thu Dec 17 17:18:06 2026', 'Sold Spell: Imaginary Bolt x1')
  assert.equal(withParcels(snap([pickup('Thu Dec 17 17:30:00 2026', 96)]), [p])?.rows.filter((r) => r.parcels === 'added').length, 1)
  const logged = snap([{ ...at('Thu Dec 17 17:18:06 2026'), kind: 'sale', item: 'Spell: Imaginary Bolt', tier: 0, count: 1, gross: 100, net: 95 }])
  assert.equal(withParcels(logged, [p]), logged, 'the same snapshot back: nothing changed')
})

test('equal amounts go in order: the older parcel names the earlier pickup', () => {
  const ah = snap([pickup('Thu Dec 17 16:51:47 2026', 95), pickup('Thu Dec 17 16:51:48 2026', 95)])
  const a = row('Money (95p)', '95', 'Thu Dec 17 09:00:00 2026', 'Sold Made Up Gem x1')
  const b = row('Money (95p)', '95', 'Thu Dec 17 08:00:00 2026', 'Sold Spell: Imaginary Bolt x1')
  const out = withParcels(ah, [a, b])
  assert.deepEqual(
    out?.rows.map((r) => [r.item, r.paid]),
    [
      ['Spell: Imaginary Bolt', at('Thu Dec 17 16:51:47 2026').ts],
      ['Made Up Gem', at('Thu Dec 17 16:51:48 2026').ts]
    ]
  )
})

test('the same window read twice is one set of parcels: nothing named or added twice', () => {
  const ah = snap([pickup('Thu Dec 17 16:51:45 2026', 380)])
  const first = [row('Money (380p)', '380', 'Thu Dec 17 11:25:40 2026', 'Sold Spell: Imaginary Bolt x1'), row('Money (902p)', '902', 'Thu Dec 17 12:30:17 2026', 'Sold Made Up Gem x1')]
  // The second read's OCR spaced a word differently and cut the Qty another way: still the same parcels.
  const second = [row('Money (380p)', '38', 'Thu Dec 17 11:25:40 2026', 'Sold Spell: ImaginaryBolt x1'), row('Money (902p)', '90', 'Thu Dec 17 12:30:17 2026', 'Sold Made Up Gem x1')]
  const once = mergeParcelReads({}, first)
  const twice = mergeParcelReads(once, second)
  assert.deepEqual(Object.keys(twice).sort(), Object.keys(once).sort())
  const out = withParcels(ah, Object.values(twice))
  assert.equal(out?.rows.length, 2, 'one named, one added')
  assert.deepEqual(out?.rows.map((r) => r.parcels), ['named', 'added'])
  assert.equal(parcelKey(first[0]), parcelKey(second[0]))
  assert.deepEqual(parseParcelReads(JSON.stringify(twice)), twice, 'the stored reads come back as kept')
})

test('a purchase parcel is the log’s purchase when the cut name starts it; one the log lacks is added with no price', () => {
  const bought: AhRow = { ...at('Thu Dec 17 19:07:56 2026'), kind: 'buy', item: 'Spell: Pretend Ward of Light', tier: 0, count: 1, gross: 60, who: 'Someone' }
  const same = row('Spell: Pretend Ward o', '1', 'Thu Dec 17 19:07:57 2026', 'Purchased')
  const ah = snap([bought])
  assert.equal(withParcels(ah, [same]), ah)
  const other = row('Spell: Made Up Hymn', '2', 'Thu Dec 17 19:08:28 2026', 'Purchased')
  const out = withParcels(ah, [same, other])
  const add = out?.rows.find((r) => r.parcels === 'added')
  assert.deepEqual({ kind: add?.kind, item: add?.item, count: add?.count, gross: add?.gross }, { kind: 'buy', item: 'Spell: Made Up Hymn', count: 2, gross: undefined })
  const line = ledgerLines(out, null).find((l) => l.parcels === 'added')
  assert.deepEqual({ dir: line?.dir, net: line?.net, price: line?.price }, { dir: 'bought', net: null, price: null })
})

// ---- a picture of the window, drawn in the game's font ----

const atlas = arialAtlas()
const NO_GDI = atlas === null ? 'no GDI Arial here (the font reader is Windows only)' : false

/** One glyph's coverage blended onto the picture, its pen at `at.pen` on the baseline `at.base`. */
function drawGlyph(img: Rgba, g: FontAtlas['glyphs'][string], at: { pen: number; base: number }, rgb: readonly [number, number, number]): void {
  const { pen, base } = at
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const c = g.cov[y * g.w + x]
      const px = pen + g.ox + x
      const py = base - g.oy + y
      if (c <= 0 || px < 0 || py < 0 || px >= img.w || py >= img.h) continue
      const o = (py * img.w + px) * 4
      for (let k = 0; k < 3; k++) img.data[o + k] = Math.round(img.data[o + k] * (1 - c) + rgb[k] * c)
    }
}

/** The window's dark background with lines of text drawn in Arial at 12 px, each `[x, text, rgb]` on its row; the rows in
 *  `selected` on the game's grey bar. */
function drawWindow(a: FontAtlas, rows: readonly (readonly [number, string, readonly [number, number, number]][])[], selected: readonly number[] = []): Rgba {
  const w = 900
  const pitch = 22
  const h = pitch * (rows.length + 1)
  const img: Rgba = { w, h, data: new Uint8Array(w * h * 4) }
  for (let i = 0; i < w * h; i++) img.data.set([20, 20, 22, 255], i * 4)
  for (const r of selected) for (let y = pitch * r + 6; y < pitch * (r + 1) + 6; y++) for (let x = 12; x < w - 20; x++) img.data.set([128, 128, 128, 255], (y * w + x) * 4)
  rows.forEach((cells, r) => {
    for (const [x0, text, rgb] of cells) {
      let pen = x0
      for (const ch of text) {
        const g = a.glyphs[ch] ?? a.glyphs[' ']
        drawGlyph(img, g, { pen, base: pitch * (r + 1) }, rgb)
        pen += g.adv
      }
    }
  })
  return img
}

const TEXT = [220, 220, 220] as const
const HEAD = [120, 150, 230] as const
const cols = (name: string, qty: string, sent: string, note: string): [number, string, readonly [number, number, number]][] => [
  [40, name, TEXT],
  [205, qty, TEXT],
  [235, 'Auction Ho', TEXT],
  [310, sent, TEXT],
  [505, note, TEXT]
]

/** A window of four parcels, the rows of `selected` (0 the first parcel) on the game's grey bar. */
const fourParcels = (a: FontAtlas, selected: readonly number[] = []): Rgba =>
  drawWindow(
    a,
    [
      [[10, 'Total Parcel Count: 4', [60, 200, 60]]],
      [
        [40, 'Item Name', HEAD],
        [205, 'Qty', HEAD],
        [235, 'From', HEAD],
        [310, 'Sent', HEAD],
        [505, 'Note', HEAD]
      ],
      // No capital I: Arial draws I and l alike, and the app tells them apart by the catalog's words (fontWords.ts).
      cols('Money (2471p)', '247', 'Thu Dec 17 12:08:16 2026', 'Sold Spell: Dreamt Bolt x1'),
      cols('Money (902p)', '902', 'Wed Dec 16 05:52:55 2026', 'Sold Fictional Blade +2 x3'),
      cols('Spell: Pretend Wa', '3', 'Thu Dec 17 19:08:28 2026', 'Purchased'),
      cols('Made Up Gem', '1', 'Thu Dec 17 19:07:11 2026', 'Purchased')
    ],
    selected.map((r) => r + 2)
  )

const FOUR_ROWS = [
  ['sold', '2026-12-17', '12:08:16', 2471, 'Spell: Dreamt Bolt', 1],
  ['sold', '2026-12-16', '05:52:55', 902, 'Fictional Blade +2', 3],
  ['bought', '2026-12-17', '19:08:28', null, 'Spell: Pretend Wa', 3],
  ['bought', '2026-12-17', '19:07:11', null, 'Made Up Gem', 1]
]

const told = (rows: readonly ParcelRow[]): unknown[] => rows.map((r) => [r.kind, r.day, r.at, r.plat ?? null, r.item, r.count])

test('a drawn Parcels window reads back row by row', { skip: NO_GDI }, async () => {
  const a = atlas as FontAtlas
  const shot = await readParcelsShot(fourParcels(a), { font: (i) => Promise.resolve(readFont(i, a)) })
  assert.deepEqual(told(shot.rows), FOUR_ROWS)
})

test('a selected row on its grey bar reads like the rest, whichever row it is', { skip: NO_GDI }, async () => {
  const a = atlas as FontAtlas
  for (const selected of [[0], [1], [2], [3], [1, 2]]) {
    const shot = await readParcelsShot(fourParcels(a, selected), { font: (i) => Promise.resolve(readFont(i, a)) })
    assert.deepEqual(told(shot.rows), FOUR_ROWS, `selected: ${selected.join(', ')}`)
  }
})

test('levelBars gives back the very picture when no row is selected', { skip: NO_GDI }, () => {
  const img = fourParcels(atlas as FontAtlas)
  assert.equal(levelBars(img), img)
})

// ---- the real window ----

const ONE_SALE = readPng(join(import.meta.dirname, 'fixtures', 'shots', 'parcels-window-one-sale.png'))
/** OCR alone, no install and no font. */
const NO_READERS: ShotReaders = { index: () => Promise.resolve(null), cell: () => null, textures: () => [] }
const FRUIT = [['sold', '2026-12-27', '15:46:26', 15010, 'Fruit', 158]]

test('one parcel, its row selected, reads as its sale by OCR alone and with the font (Malkil, 2026-12-28)', async () => {
  assert.deepEqual(told((await readParcelsShot(ONE_SALE, {})).rows), FRUIT)
  if (atlas !== null) assert.deepEqual(told((await readParcelsShot(ONE_SALE, { font: (i) => Promise.resolve(readFont(i, atlas)) })).rows), FRUIT)
})

test('that picture is known as the Parcels window by a paste and by a capture, and its sale reaches the ledger', async () => {
  // A paste, a drop and the inbox tell the window by the popup read (pictureIntake.ts).
  assert.ok(looksLikeParcelsWindow((await readPopupLines(ONE_SALE)).lines))
  const { parcels } = await readCapture(ONE_SALE, NO_READERS)
  assert.deepEqual(told(parcels?.rows ?? []), FRUIT)
  const kept = Object.values(mergeParcelReads({}, parcels?.rows ?? []))
  const out = withParcels(snap([pickup('Sun Dec 27 16:10:00 2026', 15010)]), kept)
  assert.equal(out?.rows.length, 1)
  const line = ledgerLines(out, null)[0]
  assert.deepEqual({ item: line.item, count: line.count, net: line.net, parcels: line.parcels }, { item: 'Fruit', count: 158, net: 15010, parcels: 'named' })
  assert.deepEqual(ledgerLines(withParcels(snap([]), kept), null).map((l) => [l.item, l.count, l.net, l.parcels]), [['Fruit', 158, 15010, 'added']])
})

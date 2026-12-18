// The Inventory tab's Price column (src/shared/itemPrice.ts): the owner's rule (2026-12-17) of which price a row
// shows, the log's sales and merchant offers by item, and the typed price kept in the Auction House watchlist.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AuctionHouseSnap } from '../src/shared/auctionHouse'
import { EMPTY_WATCHLIST, findWatch, normalizeBazaarWatchlist, setWatch } from '../src/shared/bazaarWatch'
import { itemPrice, logPrices, NO_PRICE_FACTS, priceKey, priceText, priceTitle, typedPrice, withTypedPrice, type PriceFacts } from '../src/shared/itemPrice'

const sale = (each: number, day = '2026-12-12', count = 1) => ({ day, at: '16:04:43', each, count })
const facts = (f: Partial<PriceFacts>): PriceFacts => ({ ...NO_PRICE_FACTS, ...f })
const DAY = Date.parse('2026-12-10T12:00:00Z')

test('a typed price beats every other', () => {
  const p = itemPrice(facts({ typed: 50, sales: [sale(900)], vendor: { copper: 2_000_000, ts: DAY }, wiki: 3000 }))
  assert.deepEqual([p?.source, p?.each], ['yours', 50])
})

test('the higher of the last sale and the merchant offer, both ways', () => {
  const sold = itemPrice(facts({ sales: [sale(900), sale(2000)], vendor: { copper: 5000, ts: DAY }, wiki: 9_999_000 }))
  assert.deepEqual([sold?.source, sold?.each], ['sold', 900], 'the newest sale, not the best one; the wiki is not asked')
  const vendor = itemPrice(facts({ sales: [sale(4)], vendor: { copper: 5000, ts: DAY } }))
  assert.deepEqual([vendor?.source, vendor?.each], ['vendor', 5])
  assert.equal(itemPrice(facts({ sales: [sale(5)], vendor: { copper: 5000, ts: DAY } }))?.source, 'sold', 'a tie names the sale')
  assert.equal(itemPrice(facts({ vendor: { copper: 14, ts: DAY } }))?.each, 0.014)
})

test('the wiki only when neither a sale nor an offer is known, and nothing when none', () => {
  assert.deepEqual(itemPrice(facts({ wiki: 195 }))?.source, 'wiki')
  assert.equal(itemPrice(facts({ wiki: 0 })), null, "the wiki's 'absolutely nothing' is no price")
  assert.equal(itemPrice(NO_PRICE_FACTS), null)
})

test("the log's sales (newest first, for one) and merchant offers, keyed by name and tier", () => {
  const ah: AuctionHouseSnap = {
    listed: 0,
    rows: [
      { ts: 1, day: '2026-12-10', at: '20:35:37', kind: 'sale', item: "Mrylokar's Greaves", tier: 2, count: 1, gross: 1000, net: 950 },
      { ts: 2, day: '2026-12-12', at: '16:04:43', kind: 'sale', item: 'Spell: Aegis of Ro', tier: 0, count: 18, gross: 1350, net: 1282 },
      { ts: 3, day: '2026-12-13', at: '10:00:00', kind: 'sale', item: 'Spell: Aegis of Ro', tier: 0, count: 1, gross: 80, net: 76 },
      { ts: 4, day: '2026-12-13', at: '10:00:00', kind: 'sale', net: 95 },
      { ts: 5, day: '2026-12-13', at: '11:00:00', kind: 'buy', item: 'Bone Chips', tier: 0, count: 1, gross: 5 }
    ],
    merchant: [
      { item: 'Gold Ring', copper: 5000, ts: 10 },
      { item: 'Gold Ring', copper: 4000, ts: 5 },
      { item: 'Crown of Rile +4', copper: 1200, ts: 11 }
    ]
  }
  const lp = logPrices(ah)
  assert.deepEqual(
    lp.sales.get(priceKey('Spell: Aegis of Ro'))?.map((s) => s.each),
    [80, 75]
  )
  assert.equal(lp.sales.get(priceKey("Mrylokar's Greaves +2"))?.[0].each, 1000)
  assert.equal(lp.sales.has(priceKey('Bone Chips')), false, 'a purchase is not a sale')
  assert.equal(lp.vendor.get(priceKey('Gold Ring'))?.copper, 5000, 'the latest offer')
  assert.equal(lp.vendor.get(priceKey('Crown of Rile +4'))?.copper, 1200)
  assert.equal(priceKey('Gold Ring +0'), priceKey('gold ring'))
})

test('a typed price round-trips through the watchlist, on the tier it was typed for', () => {
  const one = withTypedPrice(EMPTY_WATCHLIST, 'Crown of Rile +4', 2500)
  const stored = normalizeBazaarWatchlist(JSON.parse(JSON.stringify(one)))
  assert.equal(typedPrice(stored, 'Crown of Rile +4'), 2500)
  assert.equal(typedPrice(stored, 'Crown of Rile'), null, 'another tier is not priced')
  const w = findWatch(stored, 'Crown of Rile', 4)
  assert.deepEqual([w?.wts, w?.wtb], [false, false], 'a new watch alerts on nothing')
  const off = withTypedPrice(stored, 'Crown of Rile +4', null)
  assert.equal(typedPrice(off, 'Crown of Rile +4'), null)
  assert.equal(off.entries.length, 1, 'taking the price off keeps the watch')
  assert.equal(withTypedPrice(EMPTY_WATCHLIST, 'Bone Chips', null), EMPTY_WATCHLIST)
})

test('a typed price keeps the watch it lands on, alerts and all', () => {
  const list = setWatch(EMPTY_WATCHLIST, { item: 'Gold Ring', tier: null, wts: true, wtb: false, wtsMax: 40, wtsShare: null, wtbMin: null })
  const priced = withTypedPrice(list, 'Gold Ring', 60)
  assert.deepEqual(priced.entries, [{ item: 'Gold Ring', tier: null, wts: true, wtb: false, wtsMax: 40, wtsShare: null, wtbMin: null, price: 60 }])
})

test('the cell and its hover: the number for one, the others found, the stack', () => {
  const p = itemPrice(facts({ sales: [sale(1350, '2026-12-12'), sale(900, '2026-12-01')], vendor: { copper: 5250, ts: DAY }, wiki: 195 }))
  assert.ok(p !== null)
  assert.equal(priceText(p), '1,350p')
  assert.equal(
    priceTitle(p, 20),
    [
      'Last sold at the Auction House 2026-12-12: 1,350p each (2 sales, 900p to 1,350p)',
      'A merchant offered 5p 2g 5s for one (2026-12-10)',
      'Wiki merchant value: 1g 9s 5c',
      '20 of them: 27,000p',
      'Click to type your price'
    ].join('\n')
  )
  assert.equal(priceTitle(null, 1), 'Click to type your price')
})

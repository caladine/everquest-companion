// shared/itemPrice.ts — WHAT ONE OF AN ITEM IS WORTH, to help put it up at the Auction House: the Inventory tab's
// Price column (owner, 2026-12-17: "if a user sells an item, the wiki contains the price, or the user types the price
// in, we should show the price for items in the inventory tab to help them put items up for auction"; "or a vendor
// OFFERS a price"). Pure, relative imports.
//
// THE RULE (owner, 2026-12-17: "use the highest value found from SOLD or VENDOR OFFERED if available; (SOLD or VENDOR
// OFFERED) then wiki value unless manually provided an override"):
//   1. the price the player typed (`yours`) overrides everything;
//   2. else the HIGHER of what he last sold one for at the Auction House (`sold`) and what a merchant last offered
//      for one (`vendor`); a tie names the sale;
//   3. else the wiki's merchant value (`wiki`);
//   4. else nothing: no guess.
// SOLD is the Auction House only. A merchant sale's coin line names no count (`for the <item>(s)`), so it cannot say
// what one went for; the offer the game prints when the item is put in the sell slot is for one and is the vendor's
// price. Trade chat's offers are not a price here: they are someone's asking, not what the item fetched.
//
// One store for the typed price: the Auction House watchlist (shared/bazaarWatch.ts `price`), so the price typed on
// either tab is the other's too.

import type { AhRow, AuctionHouseSnap } from './auctionHouse'
import { coinText } from './auctionLedger'
import { findWatch, setWatch, type BazaarWatch, type BazaarWatchlist } from './bazaarWatch'
import { wikiCoin } from './itemPageShot'

export type PriceSource = 'yours' | 'sold' | 'vendor' | 'wiki'

/** The word the cell names its source by. */
export const PRICE_SOURCE_WORD: Readonly<Record<PriceSource, string>> = { yours: 'yours', sold: 'sold', vendor: 'vendor', wiki: 'wiki' }

/** One of the player's own Auction House sales of the item. */
export interface OwnSale {
  /** the log's date and time of day */
  day: string
  at: string
  /** platinum for one */
  each: number
  count: number
}

/** What a merchant last said it would pay for one. */
export interface VendorOffer {
  copper: number
  ts: number
}

/** Everything known about an item's price; `sales` newest first. */
export interface PriceFacts {
  /** platinum for one, as he typed it */
  typed: number | null
  sales: readonly OwnSale[]
  vendor: VendorOffer | null
  /** the wiki page's `merchant_value`, in copper */
  wiki: number | null
}

export const NO_PRICE_FACTS: PriceFacts = { typed: null, sales: [], vendor: null, wiki: null }

export interface ItemPrice {
  source: PriceSource
  /** platinum for one */
  each: number
  facts: PriceFacts
}

/** The price the rule picks, or null when nothing is known. */
export function itemPrice(f: PriceFacts): ItemPrice | null {
  if (f.typed !== null && f.typed > 0) return { source: 'yours', each: f.typed, facts: f }
  const sold = f.sales[0]?.each ?? null
  const vendor = f.vendor !== null && f.vendor.copper > 0 ? f.vendor.copper / 1000 : null
  if (vendor !== null && (sold === null || vendor > sold)) return { source: 'vendor', each: vendor, facts: f }
  if (sold !== null) return { source: 'sold', each: sold, facts: f }
  if (f.wiki !== null && f.wiki > 0) return { source: 'wiki', each: f.wiki / 1000, facts: f }
  return null
}

// ---- the log's side: his sales and the merchants' offers, by item ----------------------------------------

/** How a price is looked up: the name as the item pages and the log spell it, ` +N` and all (no ` +0`), lower case. */
export function priceKey(name: string): string {
  return name.trim().replace(/\s+\+0$/, '').toLowerCase()
}

const keyOf = (item: string, tier: number | undefined): string => priceKey(tier !== undefined && tier > 0 ? `${item} +${String(tier)}` : item)

export interface LogPrices {
  sales: ReadonlyMap<string, readonly OwnSale[]>
  vendor: ReadonlyMap<string, VendorOffer>
}

/** A sale's item and price for one; null for a sale made while away (no item), a purchase or a take-down. */
function saleOf(r: AhRow): { key: string; sale: OwnSale } | null {
  const gross = r.gross ?? 0
  if (r.kind !== 'sale' || r.item === undefined || !(gross > 0)) return null
  const count = Math.max(1, r.count ?? 1)
  return { key: keyOf(r.item, r.tier), sale: { day: r.day, at: r.at, each: gross / count, count } }
}

/** Every item's own sales (newest first) and merchant offer, keyed by `priceKey`. */
export function logPrices(ah: AuctionHouseSnap | null): LogPrices {
  const sales = new Map<string, OwnSale[]>()
  for (const r of ah?.rows ?? []) {
    const s = saleOf(r)
    if (s !== null) sales.set(s.key, [s.sale, ...(sales.get(s.key) ?? [])])
  }
  const vendor = new Map<string, VendorOffer>()
  for (const m of ah?.merchant ?? []) {
    const k = priceKey(m.item)
    const had = vendor.get(k)
    if (had === undefined || m.ts > had.ts) vendor.set(k, { copper: m.copper, ts: m.ts })
  }
  return { sales, vendor }
}

// ---- the typed price, in the watchlist ---------------------------------------------------------------------

/** The item's base name and tier (` +N`), how a watch is keyed. */
export function baseAndTier(name: string): { item: string; tier: number } {
  const m = /^(.*?)\s+\+(\d+)$/.exec(name.trim())
  return m === null ? { item: name.trim(), tier: 0 } : { item: m[1], tier: Number(m[2]) }
}

/** The price he typed for one, from the watch that covers this item and tier (the one the watch panel shows). */
export function typedPrice(list: BazaarWatchlist, name: string): number | null {
  const { item, tier } = baseAndTier(name)
  return findWatch(list, item, tier)?.price ?? null
}

/**
 * The list with his price for one set (null takes it off). It goes on the watch the panel shows for the item and
 * tier; with none, a new watch of that tier that alerts on nothing. Taking the price off keeps the watch.
 */
export function withTypedPrice(list: BazaarWatchlist, name: string, price: number | null): BazaarWatchlist {
  const { item, tier } = baseAndTier(name)
  const had = findWatch(list, item, tier)
  const base: BazaarWatch = had ?? { item, tier, wts: false, wtb: false, wtsMax: null, wtsShare: null, wtbMin: null }
  if (had === null && price === null) return list
  const next: BazaarWatch = { ...base }
  if (price !== null && price > 0) next.price = price
  else delete next.price
  return setWatch(list, next)
}

// ---- what the cell says ---------------------------------------------------------------------------------

/** The cell's number: platinum in full, under a silver in copper (`coinText`, the Auction House tab's own). */
export const priceText = (p: ItemPrice): string => coinText(p.each)

const dayOf = (ts: number): string => new Date(ts).toISOString().slice(0, 10)

/** The hover: what won, then every other price found, and the stack's worth. */
export function priceTitle(p: ItemPrice | null, count: number): string {
  const f = p?.facts ?? NO_PRICE_FACTS
  const lines: string[] = []
  if (f.typed !== null) lines.push(`Your price: ${coinText(f.typed)} each`)
  const last = f.sales[0]
  if (last !== undefined) {
    const each = f.sales.map((s) => s.each)
    const range = f.sales.length > 1 ? ` (${String(f.sales.length)} sales, ${coinText(Math.min(...each))} to ${coinText(Math.max(...each))})` : ''
    lines.push(`Last sold at the Auction House ${last.day}: ${coinText(last.each)} each${range}`)
  }
  if (f.vendor !== null) lines.push(`A merchant offered ${wikiCoin(f.vendor.copper)} for one (${dayOf(f.vendor.ts)})`)
  if (f.wiki !== null) lines.push(`Wiki merchant value: ${wikiCoin(f.wiki)}`)
  if (p !== null && count > 1) lines.push(`${String(count)} of them: ${coinText(p.each * count)}`)
  lines.push(f.typed === null ? 'Click to type your price' : 'Click to change your price')
  return lines.join('\n')
}

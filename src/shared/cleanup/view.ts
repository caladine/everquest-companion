// cleanup/view.ts — THE CLEANUP PAGE'S GROUPS, FILTERS, COUNTS AND ORDER (fork #59), so the renderer only draws. Pure.

import { coinText } from '../auctionLedger'
import { sortByColumn, type ColumnSort } from '../tableSort'
import { ACT_LABEL, CHECK_HEADINGS, type CheckHeading, type CleanAct, type CleanGroup } from './reasons'
import type { CleanRow } from './rows'

export type CleanPlace = 'bags' | 'bank' | 'hoard' | 'depot' | 'all'
export const CLEAN_PLACES: readonly CleanPlace[] = ['bags', 'bank', 'hoard', 'depot', 'all']
export type CleanKind = 'quest' | 'trade' | 'piece' | 'gear' | 'gem' | 'none'

const KIND: Readonly<Record<CleanKind, (r: CleanRow) => boolean>> = {
  quest: (r) => r.tags.quest,
  trade: (r) => r.tags.trade,
  piece: (r) => r.kind === 'piece',
  gear: (r) => r.kind === 'gear' || r.kind === 'piece',
  gem: (r) => r.kind === 'gem',
  none: (r) => r.tags.none
}

export interface CleanFilter {
  place: CleanPlace
  kind: CleanKind | null
  act: CleanAct | null
  done: ReadonlySet<string>
}

export interface CleanView {
  groups: Readonly<Record<CleanGroup, readonly CleanRow[]>>
  /** Check first under its headings, in their order, the empty ones left out */
  checks: readonly { id: CheckHeading; label: string; rows: readonly CleanRow[] }[]
  done: readonly CleanRow[]
  /** what the Safe rows ask for, before the action filter: one entry an action */
  acts: readonly { act: CleanAct; count: number }[]
  /** the action filter in force: null when no row here asks for the one pressed */
  act: CleanAct | null
  safeHere: { left: number; done: number }
  /** the slots the Free space rows give back here */
  slots: number
  /** how many are safe in each place, for its button */
  safeIn: ReadonlyMap<CleanPlace, number>
}

const ORDER: Partial<Record<CleanAct, number>> = { wear: 9, collect: 8, combine: 7, upgrade: 6, move: 5, sell: 4, save: 3 }

const inPlace = (r: CleanRow, p: CleanPlace): boolean => p === 'all' || r.lanes.has(p)
export const slotsIn = (r: CleanRow, p: CleanPlace): number => (p === 'all' ? [...r.lanes.values()].reduce((a, b) => a + b, 0) : (r.lanes.get(p) ?? 0))

/** What sells first by what it brings, then what frees most, then by name. */
function sorted(rows: readonly CleanRow[], place: CleanPlace): CleanRow[] {
  const worth = (r: CleanRow): number => (r.act === 'sell' ? (r.price ?? 0) * r.count : 0)
  return [...rows].sort((a, b) => (ORDER[b.act] ?? 0) - (ORDER[a.act] ?? 0) || worth(b) - worth(a) || slotsIn(b, place) - slotsIn(a, place) || a.name.localeCompare(b.name))
}

const SAFE_ACTS: readonly CleanAct[] = ['sell', 'either', 'destroy']

export function cleanView(rows: readonly CleanRow[], f: CleanFilter): CleanView {
  const wanted = f.kind === null ? rows : rows.filter(KIND[f.kind])
  const here = wanted.filter((r) => inPlace(r, f.place))
  const live = here.filter((r) => !f.done.has(r.id))
  const done = here.filter((r) => f.done.has(r.id))
  const of = (g: CleanGroup): CleanRow[] => sorted(live.filter((r) => r.group === g), f.place)
  const safe = of('safe')
  const check = of('check')
  const free = of('free')
  const acts = SAFE_ACTS.map((act) => ({ act, count: safe.filter((r) => r.act === act).length })).filter((a) => a.count > 0)
  const act = acts.some((a) => a.act === f.act) ? f.act : null
  const isSafe = wanted.filter((r) => r.group === 'safe' && !f.done.has(r.id))
  return {
    groups: { safe: act === null ? safe : safe.filter((r) => r.act === act), free, check, use: of('use') },
    checks: (Object.keys(CHECK_HEADINGS) as CheckHeading[]).map((id) => ({ id, label: CHECK_HEADINGS[id], rows: check.filter((r) => r.heading === id) })).filter((h) => h.rows.length > 0),
    done: sorted(done, f.place),
    acts,
    act,
    safeHere: { left: safe.length, done: done.filter((r) => r.group === 'safe').length },
    slots: free.reduce((n, r) => n + slotsIn(r, f.place), 0),
    safeIn: new Map(CLEAN_PLACES.map((p) => [p, isSafe.filter((r) => inPlace(r, p)).length]))
  }
}

/** The rows a search finds, those that start with it first. */
export function cleanSearch(rows: readonly CleanRow[], query: string): CleanRow[] {
  const q = query.trim().toLowerCase()
  const rank = (r: CleanRow): number => (r.name.toLowerCase().startsWith(q) ? 0 : 1)
  return rows.filter((r) => r.name.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

/** What to do in words, with what a merchant pays for all of it: "Sell 14p". */
export function actWords(r: CleanRow): string {
  return r.act === 'sell' && r.price !== undefined ? `${ACT_LABEL.sell} ${coinText((r.price * r.count) / 1000)}` : ACT_LABEL[r.act]
}

export type CleanCol = 'name' | 'act' | 'why'
export const CLEAN_COLS: readonly CleanCol[] = ['name', 'act', 'why']

/** The rows by a pressed header; none pressed, in the page's own order. */
export function sortClean(rows: readonly CleanRow[], sort: ColumnSort<CleanCol> | null): readonly CleanRow[] {
  return sort === null ? rows : sortByColumn(rows, sort, (r, k) => (k === 'act' ? actWords(r) : r[k]), (r) => r.name)
}

/** Every held row a search finds, then what it finds that is not held. */
export function searchRows(rows: readonly CleanRow[], query: string, others: readonly CleanRow[]): CleanRow[] {
  const mine = cleanSearch(rows, query)
  const had = new Set(rows.map((r) => r.base.toLowerCase()))
  return [...mine, ...others.filter((r) => !had.has(r.base.toLowerCase()))]
}

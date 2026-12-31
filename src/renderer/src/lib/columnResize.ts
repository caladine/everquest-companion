// lib/columnResize.ts: WHAT A DRAG ON A FITTED TABLE'S HEADER DOES TO ITS WIDTHS (owner, 2026-12-17, the Inventory
// tab on a very wide window, the Item column taking most of it and the rest bunched at the right: "allow users to
// adjust column widths if they want to").
//
// THE RULE, for every table sized through `columnFit.ts` (FitColGroup + fitTableSx):
//   1. Nothing stored is today's fit, exactly: a table nobody dragged draws as it did.
//   2. THE GRABBED EDGE FOLLOWS THE MOUSE, AND ONLY THAT COLUMN CHANGES (owner, 2026-12-27, the Loot tab beside the Gear
//      tab: "column resizing is..... weird.....seems to work correctly on the gear tab"). The first drag gives every
//      drawn column the width it is drawn at (`ALL_STATED`), so none gives or takes the room; the columns to the right
//      move along. Until then the flex column (the name) takes what the others leave, and a column right of it grew at
//      its LEFT edge while the grabbed one stood still.
//   3. After a drag the table is as wide as its columns: wider than its panel it scrolls sideways in its box, narrower it
//      leaves the rest of the panel empty. A width stays inside `userBounds` (its header floor up to a little less than
//      the table's panel), the flex column's too.
//   4. A double-click on an edge (or Enter on it) forgets that column's width: it is back to its fit. Every table has
//      a way to forget them all ("Reset column widths"), which is the way back to rule 1.
//   5. The widths are stored per table, by column id (`TABLE_WIDTH_KEYS`), and survive a restart; a column the table
//      no longer draws is ignored, never an error.
//
// PURE AND NODE-TESTABLE (`tests/columnResize.test.mts`). The DOM half is `ColumnResizeGrip.tsx` (the grip, shared
// with the Gear tab) and `useColumnResize.tsx` (the store and the header cells' grips).

import { ALL_STATED, clampToBounds, type ColumnBounds } from './columnFit'

/** The widths a user dragged, px by column id. */
export type UserWidths = Readonly<Record<string, number>>

/** One arrow key on a focused grip, px. */
export const RESIZE_STEP_PX = 8

/**
 * The localStorage key each table's dragged widths are stored under, one per table. A key is a promise to every
 * install that wrote it: never rename, only add. The Gear table keeps its own `eq.gear.widths` (gear/useGearPrefs.ts).
 */
export const TABLE_WIDTH_KEYS = {
  inventory: 'eq.inventory.widths',
  carryAll: 'eq.character.carry.widths',
  lootGrouped: 'eq.loot.grouped.widths',
  lootFlat: 'eq.loot.flat.widths',
  lootEngine: 'eq.loot.engine.widths',
  gaps: 'eq.gaps.widths',
  petsPlan: 'eq.pets.plan.widths',
  petsStorage: 'eq.pets.storage.widths',
  petsWish: 'eq.pets.wish.widths',
  crawlPlaces: 'eq.overview.crawlPlaces.widths',
  voidMotes: 'eq.gear.motes.widths',
  spellbook: 'eq.spells.book.widths',
  spellSetAdvice: 'eq.spells.setAdvice.widths',
  spellUpgrades: 'eq.spells.upgrades.widths',
  spellTiers: 'eq.spells.tiers.widths'
} as const

/** A stored map, or `null` when nothing usable is stored: non-numbers and non-positive widths drop, the rest round. */
export function sanitizeUserWidths(raw: unknown): UserWidths | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const out: Record<string, number> = {}
  for (const [id, px] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof px === 'number' && Number.isFinite(px) && px > 0) out[id] = Math.round(px)
  }
  return Object.keys(out).length === 0 ? null : out
}

/** The map with one column set. */
export function withUserWidth(user: UserWidths | null, id: string, px: number): UserWidths {
  return { ...(user ?? {}), [id]: Math.round(px) }
}

/** The map with one column forgotten (back to its fit); `null` once nothing is left. */
export function withoutUserWidth(user: UserWidths | null, id: string): UserWidths | null {
  if (user?.[id] === undefined) return user
  const { [id]: _gone, ...rest } = user
  return Object.keys(rest).every((k) => k === ALL_STATED) ? null : rest
}

/** What a gesture on one table works from: its columns in draw order, and each one's bounds. */
export interface ResizeTable {
  ids: readonly string[]
  bounds: Readonly<Record<string, ColumnBounds>>
}

/** One gesture on a column's edge: the column, the px moved since it began, and every column's drawn width then. */
export interface EdgeMove {
  id: string
  dx: number
  start: Readonly<Record<string, number>>
}

/**
 * The width a gesture stores. A column drawn at the panel's limit whose stored width is wider keeps the stored one until
 * the gesture makes it narrower than the limit: a press, or a pull further out, in a small window loses nothing.
 */
export function draggedPx(px: number, bounds: ColumnBounds, stored: number | undefined): number {
  const w = clampToBounds(px, bounds)
  return stored !== undefined && stored > bounds.max && w >= bounds.max ? stored : w
}

/**
 * The map after a gesture on a column's edge (the file header's rule 2): that column at its new width, every other drawn
 * one as it was. A width stored before stays as stored, wider than the panel or not.
 */
export function resizeColumn(user: UserWidths | null, table: ResizeTable, { id, dx, start }: EdgeMove): UserWidths | null {
  const bounds = table.bounds[id]
  const from = start[id]
  if (bounds === undefined || from === undefined) return user
  const out: Record<string, number> = { ...(user ?? {}), [ALL_STATED]: 1 }
  for (const c of table.ids) if (out[c] === undefined && start[c] !== undefined) out[c] = Math.round(start[c])
  return withUserWidth(out, id, draggedPx(from + dx, bounds, user?.[id]))
}

/** A double-click (or Enter) on `id`'s edge: that column goes back to its fit. */
export const resetColumn = withoutUserWidth

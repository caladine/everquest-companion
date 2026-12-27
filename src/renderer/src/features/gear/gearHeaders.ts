// gear/gearHeaders.ts — WHAT EACH GEAR TABLE HEADER SAYS, and how narrow its column may go
// (owner, 2026-12-10).
//
// THE SHORT HEADERS. The owner reads thirteen stat columns at once, and long header words cost a
// column its room: the saves read EverQuest's own resist abbreviations (FR, CR, MR, DR, PR, and VR
// for Void), Wish list reads Wish, Owned reads Own, ATTACK reads ATK. ONLY THE HEADER changes. The
// stat keys, the search tokens, the stored widths, the Columns picker's words and every other tab
// keep `gearColumns.columnLabel` (the Void motes tab reads it), and a shortened header carries its
// full name as a hover title ("Save vs Fire").
//
// THE FLOOR. A header that is cut off was the bug ("AC" read "A", "STA" read "ST", "SV DISEASE"
// read "SV DISEA"): a column the user dragged, double-clicked or fitted to its numbers was narrower
// than its label plus the sort arrow, and the next sticky header painted over the rest. So a
// column is never stated narrower than its header (`headerMinPx`): the drag stops there, a fit
// never lands under it, and a stored width below it is drawn at it.
//
// THE TEXT WIDTH IS ESTIMATED, NOT MEASURED, deliberately (maps/labelLayout.ts states the same
// trade): a measurement needs a laid-out header, which a width decided BEFORE the header renders
// cannot have, and it would make the floor untestable under node. The per-glyph advances are
// generous for the app's font (Inter, else Segoe UI, at the head cell's 14px), so the estimate
// errs wide by a few pixels rather than clipping.
//
// PURE AND NODE-TESTABLE (relative value imports, the house law) — `tests/gearHeaders.test.mts`.

import { FIT_MAX_PX, clampToBounds, dragBounds, type ColumnBounds, type FitKind } from '../../lib/columnFit'
import { draggedPx } from '../../lib/columnResize'
import { columnLabel, defaultColumnPx } from './gearColumns'
import { clampGearWidth, fitColumnWidth, type CellMeasure, type GearColumnWidths } from './gearPrefs'
import type { GearSortKey } from './gearFilter'

/** The header's words where they are not the column's `columnLabel`: the identity columns and the shortened stats. */
const HEADER_WORDS: Readonly<Partial<Record<string, string>>> = {
  name: 'Item',
  wish: 'Wish',
  owned: 'Own',
  source: 'Source',
  slot: 'Slot',
  classes: 'Classes',
  zone: 'Zone',
  zoneLevel: 'Level',
  mob: 'Mob',
  ATTACK: 'ATK',
  SV_FIRE: 'FR',
  SV_COLD: 'CR',
  SV_MAGIC: 'MR',
  SV_DISEASE: 'DR',
  SV_POISON: 'PR',
  SV_VOID: 'VR'
}

/** The full name of every SHORTENED header — its hover title, and the Columns picker's word for it. */
const FULL_NAME: Readonly<Partial<Record<string, string>>> = {
  wish: 'Wish list',
  owned: 'Owned',
  ATTACK: 'Attack',
  SV_FIRE: 'Save vs Fire',
  SV_COLD: 'Save vs Cold',
  SV_MAGIC: 'Save vs Magic',
  SV_DISEASE: 'Save vs Disease',
  SV_POISON: 'Save vs Poison',
  SV_VOID: 'Save vs Void'
}

/** The words a header shows for a column id (`data-col`): `SV_FIRE` reads `FR`, `HP` stays `HP`. */
export function headerLabel(id: string): string {
  return HEADER_WORDS[id] ?? columnLabel(id as GearSortKey)
}

/** The full name a shortened header stands for, or undefined when the header already says it. */
export function headerFullName(id: string): string | undefined {
  return FULL_NAME[id]
}

/** The column's name in words, for a list with room for it (the Columns picker): the full name if shortened. */
export function columnName(id: string): string {
  return headerFullName(id) ?? headerLabel(id)
}

/**
 * A header's hover title: its full name when the header is shortened, then the column's own
 * explanation when it has one ("Wish list. Add to or remove from the wish list"). Undefined when
 * there is nothing to add, so a plain header carries no empty tooltip.
 */
export function headerTitle(id: string, hint?: string): string | undefined {
  const parts = [headerFullName(id), hint].filter((p): p is string => p !== undefined && p !== '')
  return parts.length === 0 ? undefined : parts.join('. ')
}

/** The head cell's font size in px: MUI's head cell is `body2`, 0.875rem. */
const HEADER_FONT_PX = 14

/** Each glyph class's advance in em, generous for Inter and Segoe UI; the first match wins. */
const GLYPH_EM: readonly (readonly [RegExp, number])[] = [
  [/[MW]/, 1],
  [/[IJ]/, 0.36],
  [/[mw]/, 0.88],
  [/[ijlftr]/, 0.36],
  [/[A-Z]/, 0.75],
  [/[0-9%]/, 0.64],
  [/[a-z]/, 0.6],
  [/ /, 0.3]
]
/** Punctuation and anything else. */
const OTHER_EM = 0.45

/** A header label's estimated width in px at the head cell's font (see the file header). */
export function headerTextPx(label: string): number {
  let em = 0
  for (const ch of label) em += GLYPH_EM.find(([re]) => re.test(ch))?.[1] ?? OTHER_EM
  return em * HEADER_FONT_PX
}

/**
 * Every header cell's padding, each side, in px — centred text needs no more (GearTableHead states it). 4 since
 * 2026-12-14 (was 6): the numbers and Level are as wide as their headers, and the default set must fit a 1280 px
 * window (owner: "tighten the padding").
 */
export const HEADER_PAD_PX = 4
/** The sort arrow beside a label: MUI's 18px icon plus a 2px gap. */
export const SORT_ARROW_PX = 20

/**
 * THE NARROWEST A COLUMN MAY BE: its header's label, the sort arrow it shows when that column is
 * sorted, and the header padding on both sides — so the label is whole and the arrow is on screen
 * whichever column is sorted. Never under the drag clamp's own minimum.
 */
export function headerMinPx(id: string): number {
  return clampGearWidth(Math.ceil(headerTextPx(headerLabel(id)) + SORT_ARROW_PX + 2 * HEADER_PAD_PX))
}

/**
 * WHAT A COLUMN HOLDS, so how wide it may grow (owner, 2026-12-12: "just allow things to increase to
 * maximums if they need to (set some max)"): the shared kinds of `lib/columnFit.ts`. The name is a name, the
 * places a mob or zone is named in are places, Owned and the skill mod are words, everything else a number.
 */
export function columnFitKind(id: string): FitKind {
  if (id === 'name') return 'name'
  if (id === 'wish') return 'control'
  if (id === 'slot' || id === 'classes' || id === 'zone' || id === 'mob') return 'place'
  if (id === 'owned' || id === 'source' || id === 'SKILL_MOD') return 'text'
  return 'number'
}

/**
 * The side columns' own maxima: the gear table draws twenty columns, so a slot list, a class list, an owned
 * line, a zone or a mob stops a little short of the shared kinds' (each cell ellipsises and has its title).
 */
const SIDE_MAX_PX: Readonly<Partial<Record<string, number>>> = { slot: 150, classes: 150, owned: 170, zone: 180, mob: 180 }

/** The widest the app makes a column by itself (its fit, a double-click, Fit columns): its kind's maximum, never under its header. */
export function columnMaxPx(id: string): number {
  return Math.max(SIDE_MAX_PX[id] ?? FIT_MAX_PX[columnFitKind(id)], headerMinPx(id))
}

/** A dragged width's bounds: the header floor up to a little less than the table's panel, the app's one rule (`dragMaxPx`). */
const gearDragBounds = (id: string, pane: number): ColumnBounds => dragBounds(headerMinPx(id), pane)

/**
 * The px a column states in pixel mode: the player's stored width, held to the panel (`pane`, 0 until measured), or
 * (none stored for it) its fit to the content when the table measured one, else the pixel default, up to its kind's
 * maximum (`columnMaxPx`). Never under its header floor. GearHead states it, GearTable sums it.
 */
export function statedColumnPx(id: string, widths: GearColumnWidths | null, room: { fit?: number; pane?: number } = {}): number {
  const stored = widths?.[id]
  if (stored !== undefined) return clampToBounds(stored, gearDragBounds(id, room.pane ?? 0))
  return Math.min(columnMaxPx(id), Math.max(room.fit ?? defaultColumnPx(id), headerMinPx(id)))
}

/** A drag's width for a column: never under the header floor, nor over the panel's limit (`draggedPx` for a `stored` one held there). */
export function dragColumnPx(id: string, value: number, pane = 0, stored?: number): number {
  return clampGearWidth(draggedPx(value, gearDragBounds(id, pane), stored))
}

/**
 * THE MAP A GRIP GESTURE STARTS FROM (drag or double-click fit), one entry per drawn column.
 *
 * In fit mode it is what is DRAWN (`rendered`, rounded): the automatic layout's widths are the
 * ones the user sees, and the first gesture freezes them as pixels. In pixel mode it is what is
 * STATED (`statedColumnPx`), never the drawn width: a stated set narrower than the pane is
 * stretched to fill it (`tableLayout: fixed` hands the surplus to every column), so the drawn
 * widths are the stated ones plus a share of the surplus, and seeding from them stated that share
 * back on every gesture. A second double-click then drew the Item column at 207px where the first
 * drew 216 (e2e red 2026-12-12, once the lighter default set of 2026-12-11 left the fitted table
 * narrower than the pane). Seeded from the stated map, the same content gives the same map.
 *
 * Only the column being dragged may pass its kind's maximum: the others freeze at what is drawn up to that maximum, so
 * the Item column's share of a wide window is not stored as a width the player asked for. A stored width stays as stored,
 * wider than the panel or not, so a drag in a small window does not shrink the others for good.
 */
export function gripSeedWidths(
  rendered: Readonly<Record<string, number>>,
  widths: GearColumnWidths | null,
  pixel: boolean
): GearColumnWidths {
  const out: GearColumnWidths = {}
  for (const [id, px] of Object.entries(rendered)) out[id] = pixel ? (widths?.[id] ?? statedColumnPx(id, widths)) : Math.min(columnMaxPx(id), Math.round(px))
  return out
}

/** One drawn column as the fit reads it: its id and the measures of its mounted cells. */
export interface ColumnMeasure {
  id: string
  cells: readonly CellMeasure[]
}

/** One column's fit: the widest of its cells (each with its own padding) and its header floor, up to its max. */
export function fitColumnPx(id: string, cells: readonly CellMeasure[]): number {
  return Math.min(columnMaxPx(id), fitColumnWidth(cells, headerMinPx(id)))
}

/**
 * FIT COLUMNS (owner, 2026-12-10: no more "14 different columns 1 at a time"): every drawn column
 * fitted in one go, the double-click's arithmetic over each. The answer is a WHOLE new width map,
 * so the remembered widths are replaced, not merged: a column not drawn now keeps no stored width.
 */
export function fitAllWidths(columns: readonly ColumnMeasure[]): GearColumnWidths {
  const out: GearColumnWidths = {}
  for (const c of columns) out[c.id] = fitColumnPx(c.id, c.cells)
  return out
}

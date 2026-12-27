// cleanup/sheets.ts — WHAT BEST IN SLOT WOULD WEAR OF WHAT IS HELD (fork #59; the owner: "it should use their settings
// from the bis page"): the tab's own sheet (`buildBisSheet`) run over the held gear at its own levels, once a board: the
// one in use, each saved list, the best set of each resist, and one a class the player keeps gear for. Pure.

import type { ClassAbbr } from '../classCombo'
import { buildBisSheet, type BisCell, type BisOptions, type BisSheet } from '../planner/bisSheet'
import { wornUpgrade } from '../planner/bisUpgrade'
import type { GearRow } from '../planner/gear'
import { SPLIT_RESISTS, uniformBoard, type TierSetup } from '../planner/tierChips'
import type { TierModel } from '../planner/tierWeights'
import type { PlanSlotId } from '../planner/types'
import { finish, type Steps } from '../steps'
import { copyOf, isLoose, type Copy } from './copies'
import type { Verdict } from './reasons'
import type { CleanupHeld, CleanupWorld } from './types'

export interface CleanupBoard {
  /** what an item this board uses is told */
  verdict: Verdict
  setup: TierSetup
  model: TierModel
  classes: readonly ClassAbbr[]
  /** the board in use: what it picks over what is worn is told to be worn */
  active?: true
}

export interface SheetAsk {
  held: readonly CleanupHeld[]
  gearOf: CleanupWorld['gearOf']
  deity: string | null
  boards: readonly CleanupBoard[]
  /** item keys the player took off the sheet */
  excluded: ReadonlySet<string>
  hasteRoom: number
  statCaps?: BisOptions['statCaps']
  outside?: BisOptions['outside']
  /** the name worn in each cell, ` +N` and all */
  worn: ReadonlyMap<PlanSlotId, string>
}

export interface SheetAnswer {
  use: ReadonlyMap<string, Verdict>
  twice: ReadonlySet<string>
}

const RESIST_WORD: Readonly<Record<(typeof SPLIT_RESISTS)[number], string>> = { SV_FIRE: 'fire', SV_COLD: 'cold', SV_MAGIC: 'magic', SV_DISEASE: 'disease', SV_POISON: 'poison' }

/** One board a resist: that resist first, then hit points. */
export function resistBoards(model: TierModel, classes: readonly ClassAbbr[]): CleanupBoard[] {
  return SPLIT_RESISTS.map((r) => ({
    verdict: { code: 'resistSet', x: RESIST_WORD[r] },
    setup: { board: { ...uniformBoard('Off'), [r]: 'S', HP: 'C' }, step: 4, split: true, caps: {} },
    model,
    classes
  }))
}

const rowKey = (c: Copy): string => `${c.key}|${String(c.plus)}`

interface Pool {
  rows: GearRow[]
  owned: Map<string, number>
  /** row key -> the copies of it, a worn one first */
  copies: Map<string, Copy[]>
}

function poolOf(ask: SheetAsk): Pool {
  const pool: Pool = { rows: [], owned: new Map(), copies: new Map() }
  for (const h of ask.held) {
    if (h.gem !== undefined || h.mark === 'junk' || (h.lane !== 'worn' && !isLoose(h.lane))) continue
    const c = copyOf(ask, h.item, h)
    if (c.row === undefined || (ask.excluded.has(c.row.key) && !c.worn)) continue
    const key = rowKey(c)
    const had = pool.copies.get(key)
    if (had === undefined) pool.rows.push({ ...c.row, key })
    pool.copies.set(key, [...(had ?? []), c].sort((a, b) => Number(b.worn) - Number(a.worn)))
    pool.owned.set(key, (pool.owned.get(key) ?? 0) + c.count)
  }
  return pool
}

const optionsFor = (b: CleanupBoard, ask: SheetAsk, pool: Pool): BisOptions => ({
  rows: pool.rows,
  owned: pool.owned,
  held: pool.owned,
  setup: b.setup,
  model: b.model,
  classes: b.classes,
  deity: ask.deity,
  hasteRoom: ask.hasteRoom,
  ...(ask.statCaps === undefined ? {} : { statCaps: ask.statCaps }),
  ...(ask.outside === undefined ? {} : { outside: ask.outside })
})

/** What is worn in a cell, as a row of the pool. */
function wornRows(ask: SheetAsk): (cell: PlanSlotId) => GearRow | undefined {
  const rows = new Map<PlanSlotId, GearRow | undefined>()
  for (const [cell, name] of ask.worn) {
    const c = copyOf(ask, name)
    rows.set(cell, c.row === undefined ? undefined : { ...c.row, key: rowKey(c) })
  }
  return (cell) => rows.get(cell)
}

/** The picks of a sheet, each by its row key, with how many cells it fills. */
function picks(cells: readonly BisCell[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const c of cells) if (c.pick !== undefined) out.set(c.pick.row.key, (out.get(c.pick.row.key) ?? 0) + 1)
  return out
}

function wearWord(row: GearRow, sheet: BisSheet, opts: BisOptions, wornIn: (cell: PlanSlotId) => GearRow | undefined): Verdict | undefined {
  const cells = sheet.cells.filter((c) => c.pick?.row.key === row.key)
  const u = wornUpgrade(row, { cells: cells.length === 0 ? sheet.cells : cells, wornIn, opts })
  if (u?.worn === undefined) return undefined
  const was = wornIn(u.cell)
  const plus = Number(was?.key.split('|')[1] ?? 0)
  return { code: 'wear', x: plus > 0 ? `${u.worn} +${String(plus)}` : u.worn }
}

/** What the board in use says of a pick that is not worn, over what is worn there. */
function notWorn(key: string, { ask, pool, sheet, opts }: { ask: SheetAsk; pool: Pool; sheet: BisSheet; opts: BisOptions }): Verdict | undefined {
  const row = pool.rows.find((r) => r.key === key)
  if (row === undefined || ask.worn.size === 0 || pool.copies.get(key)?.[0].worn === true) return undefined
  return wearWord(row, sheet, opts, wornRows(ask))
}

/** Every held copy a board would wear, told by the first board that does; a breath after each board. */
export function* sheetSteps(ask: SheetAsk): Steps<SheetAnswer> {
  const pool = poolOf(ask)
  const use = new Map<string, Verdict>()
  const twice = new Set<string>()
  for (const b of ask.boards) {
    const opts = optionsFor(b, ask, pool)
    const sheet = buildBisSheet(opts)
    for (const [key, n] of picks(sheet.cells)) {
      const copies = pool.copies.get(key) ?? []
      if (n > 1 && copies.length > 0) twice.add(copies[0].key)
      const verdict = (b.active === true ? notWorn(key, { ask, pool, sheet, opts }) : undefined) ?? b.verdict
      for (const c of copies.slice(0, n).filter((x) => !use.has(x.id))) use.set(c.id, verdict)
    }
    yield
  }
  return { use, twice }
}

export const sheetUse = (ask: SheetAsk): SheetAnswer => finish(sheetSteps(ask))

// shared/loadoutGear.ts — WHAT EACH CLASS LOADOUT HAS EQUIPPED (fork #43, manlaan 2026-12-18: "track which
// loadouts have which gear equipped ... I might delete something one of the other loadouts is using";
// requirements/inventory.md). Pure: no fs, no Electron; main stores it, the Inventory tab reads it.
//
// WHERE A LOADOUT'S GEAR COMES FROM. The game keeps no list of it anywhere a program can read: the
// `<Name>_<server>_LO<n>.ini` files hold each loadout's hot buttons, spell sets and auto skills, the `UI_`
// files its window positions, and the inventory export lists only what is worn NOW (checked 2026-12-18 on the
// owner's install). So the app remembers: every `/outputfile inventory` it reads is kept as a SNAPSHOT of the
// worn slots (main, `noteExport`), and is then FILED under the loadout that was in force when the file was
// written (`fileExport`), replacing that loadout's older one.
//
// WHICH LOADOUT. The log never prints a loadout swap or a loadout's name; the character's own `/who` row is the
// one line that names its classes (shared/classCombo.ts). An export is filed only when the class-combo interval
// covering its time has every slot STATED (a `/who` row or the player's own correction), never on inference
// (`statedClassesAt`): an export taken after a swap that printed nothing would otherwise land on the old
// loadout, hide that loadout's real gear, and tell the player a piece no loadout wears is free to destroy.
// An export no stated loadout covers stays PENDING (listed, with how to file the next one) until the player
// forgets it or the cap drops it.
//
// A LOADOUT IS ITS CLASS SET (`loadoutKey`, sorted): two loadouts with the same three classes are one here
// (an owner question, requirements/inventory.md 2026-12-18). The label keeps the `/who` order.
//
// THE FILING IS A TIME JOIN DONE ONCE, then kept (`classes` on the stored loadout). The combo module's intervals
// are not kept across a log archive, so a join redone later could find no interval at all; a snapshot filed
// while its `/who` was in the folded history keeps its loadout after that history is archived.

import { isClassAbbr, resolvedClasses, MAX_COMBO_SLOTS, type ClassAbbr, type ComboInterval } from './classCombo'
import { comboAt, loadoutUncertain } from './comboIndex'
import { sheetCells } from './characterSheet'
import type { InventoryDump } from './outputs/inventory'

/** One worn slot of an export: the sheet's cell id (`primary`, `ear1`, …) and the name as the export wrote it. */
export interface GearSlot {
  slot: string
  name: string
}

/** One export's worn slots, at the export file's time (epoch ms: when the PLAYER wrote it). */
export interface GearSnapshot {
  at: number
  slots: GearSlot[]
}

/** A snapshot filed under the loadout in force at its time; `classes` in the `/who` row's order. */
export interface LoadoutGear extends GearSnapshot {
  classes: ClassAbbr[]
}

/** One character's memory: the filed loadouts (one per class set) and the exports not filed yet. */
export interface LoadoutGearState {
  loadouts: LoadoutGear[]
  pending: GearSnapshot[]
  /**
   * The newest export time ever kept. The export file is read again at every startup and character switch, so
   * without it a loadout or pending export the player forgot came back on the next read (`noteExport`).
   */
  seen?: number
}

/** Every character's, by main's `characterId`. */
export type LoadoutGearStore = Record<string, LoadoutGearState>

export const EMPTY_LOADOUT_GEAR: LoadoutGearState = { loadouts: [], pending: [] }

/** Exports kept unfiled, newest first; an older one past it is dropped. */
export const PENDING_CAP = 12
/** Loadouts kept per character (the game's own limit is a handful; this only bounds a damaged file). */
export const LOADOUTS_CAP = 40
/** Characters kept; the longest-unseen one goes first. */
export const CHARACTERS_CAP = 30
/** Worn slots in one snapshot: the sheet's 24 cells and room for a token it has no cell for. */
const SLOTS_CAP = 40

/** A loadout's identity: its classes as a set. */
export function loadoutKey(classes: readonly string[]): string {
  return [...classes].sort().join('/')
}

/** What a loadout is called on screen: its classes in the `/who` row's order. */
export function loadoutLabel(classes: readonly string[]): string {
  return classes.join('/')
}

/** An export's worn slots at its time: every grid cell that holds something, then anything worn the grid has no cell for. */
export function wornSnapshot(dump: InventoryDump, at: number): GearSnapshot {
  const { cells, unplaced } = sheetCells(dump)
  const slots = [...cells, ...unplaced].flatMap((c) => (c.item === null ? [] : [{ slot: c.id, name: c.item.name }]))
  return { at, slots }
}

// ---- the normalizers (main validates everything the renderer or a hand-edited file hands it) ----------------

function slotsOf(raw: unknown): GearSlot[] | null {
  if (!Array.isArray(raw)) return null
  const out: GearSlot[] = []
  for (const s of raw.slice(0, SLOTS_CAP)) {
    if (s === null || typeof s !== 'object') continue
    const { slot, name } = s as { slot?: unknown; name?: unknown }
    if (typeof slot === 'string' && slot !== '' && typeof name === 'string' && name.trim() !== '') out.push({ slot, name })
  }
  return out
}

export function normalizeSnapshot(raw: unknown): GearSnapshot | null {
  if (raw === null || typeof raw !== 'object') return null
  const { at, slots } = raw as { at?: unknown; slots?: unknown }
  const s = slotsOf(slots)
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0 || s === null) return null
  return { at, slots: s }
}

/** 1-3 distinct class codes, or null; anything else is refused whole. */
export function normalizeClasses(raw: unknown): ClassAbbr[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_COMBO_SLOTS) return null
  if (new Set(raw).size !== raw.length) return null
  return raw.every(isClassAbbr) ? [...raw] : null
}

function normalizeLoadout(raw: unknown): LoadoutGear | null {
  const snap = normalizeSnapshot(raw)
  const classes = normalizeClasses((raw as { classes?: unknown } | null)?.classes)
  return snap === null || classes === null ? null : { ...snap, classes }
}

const newestFirst = <T extends { at: number }>(list: T[]): T[] => list.sort((a, b) => b.at - a.at)

export function normalizeLoadoutGearState(raw: unknown): LoadoutGearState {
  if (raw === null || typeof raw !== 'object') return EMPTY_LOADOUT_GEAR
  const { loadouts, pending, seen: seenAt } = raw as { loadouts?: unknown; pending?: unknown; seen?: unknown }
  const byKey = new Map<string, LoadoutGear>()
  for (const l of Array.isArray(loadouts) ? loadouts : []) {
    const ok = normalizeLoadout(l)
    if (ok === null) continue
    const k = loadoutKey(ok.classes)
    const had = byKey.get(k)
    if (had === undefined || had.at < ok.at) byKey.set(k, ok)
  }
  const filedAt = new Set([...byKey.values()].map((l) => l.at))
  const seen = new Set<number>()
  const waiting: GearSnapshot[] = []
  for (const p of Array.isArray(pending) ? pending : []) {
    const ok = normalizeSnapshot(p)
    if (ok === null || filedAt.has(ok.at) || seen.has(ok.at)) continue
    seen.add(ok.at)
    waiting.push(ok)
  }
  return withSeen({ loadouts: newestFirst([...byKey.values()]).slice(0, LOADOUTS_CAP), pending: newestFirst(waiting).slice(0, PENDING_CAP) }, seenAt)
}

/** `seen`: the stored one or the newest export kept, whichever is later; absent while nothing was ever kept. */
function withSeen(kept: LoadoutGearState, raw: unknown): LoadoutGearState {
  const stored = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
  const newest = Math.max(stored, ...kept.loadouts.map((l) => l.at), ...kept.pending.map((p) => p.at))
  return newest > 0 ? { ...kept, seen: newest } : kept
}

export function normalizeLoadoutGearStore(raw: unknown): LoadoutGearStore {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: LoadoutGearStore = {}
  const entries = Object.entries(raw as Record<string, unknown>).filter(([who]) => who !== '')
  // Insertion order is last-written last (`withCharacter`), so the cap keeps the newest characters.
  for (const [who, state] of entries.slice(-CHARACTERS_CAP)) out[who] = normalizeLoadoutGearState(state)
  return out
}

/** The store with one character's state replaced and filed last, so the character cap drops the longest-unseen. */
export function withCharacter(store: LoadoutGearStore, who: string, state: LoadoutGearState): LoadoutGearStore {
  const { [who]: _old, ...rest } = store
  return normalizeLoadoutGearStore({ ...rest, [who]: state })
}

// ---- the moves ------------------------------------------------------------------------------------------------

/**
 * An export was read: keep it as pending, unless it is no newer than the newest export ever kept (`seen`): that very
 * file read again (a startup, a switch back), kept or filed or FORGOTTEN, is not news. The same state object comes
 * back when nothing changed, so the caller writes only on a change.
 */
export function noteExport(state: LoadoutGearState, snap: GearSnapshot): LoadoutGearState {
  if (snap.at <= (state.seen ?? 0) || state.loadouts.some((l) => l.at === snap.at) || state.pending.some((p) => p.at === snap.at)) return state
  return normalizeLoadoutGearState({ ...state, pending: [snap, ...state.pending] })
}

/**
 * File a pending export under `classes`: it replaces that loadout's snapshot when it is newer, and is dropped
 * when the loadout already holds a newer one. An `at` that is not pending changes nothing.
 */
export function fileExport(state: LoadoutGearState, at: number, classes: readonly ClassAbbr[]): LoadoutGearState {
  const snap = state.pending.find((p) => p.at === at)
  if (snap === undefined || classes.length === 0) return state
  const pending = state.pending.filter((p) => p.at !== at)
  const k = loadoutKey(classes)
  const had = state.loadouts.find((l) => loadoutKey(l.classes) === k)
  if (had !== undefined && had.at >= at) return normalizeLoadoutGearState({ ...state, pending })
  const loadouts = [...state.loadouts.filter((l) => l !== had), { ...snap, classes: [...classes] }]
  return normalizeLoadoutGearState({ ...state, loadouts, pending })
}

/** Forget a filed loadout (by `loadoutKey`) or a pending export (by its time). */
export function forgetGear(state: LoadoutGearState, what: { loadout?: string; pending?: number }): LoadoutGearState {
  return normalizeLoadoutGearState({
    ...state,
    loadouts: state.loadouts.filter((l) => loadoutKey(l.classes) !== what.loadout),
    pending: state.pending.filter((p) => p.at !== what.pending)
  })
}

// ---- the join -------------------------------------------------------------------------------------------------

/**
 * The loadout STATED at `ts`: the classes of the combo interval covering it when every slot holds one class and
 * at least one was named by a `/who` row or the player (never inference alone), else null.
 */
export function statedClassesAt(intervals: readonly ComboInterval[], ts: number): ClassAbbr[] | null {
  const interval = comboAt(intervals, ts)
  if (interval === null || interval.slots.length === 0 || loadoutUncertain(interval)) return null
  if (interval.slots.some((s) => s.candidates.length !== 1 || s.provenance === 'inferred')) return null
  return resolvedClasses(interval)
}

/** One filing the renderer asks main for. */
export interface Filing {
  at: number
  classes: ClassAbbr[]
}

/** A filing's identity, so the renderer asks each once. */
export const filingKey = (f: Filing): string => `${String(f.at)}|${f.classes.join('/')}`

/**
 * Each pending export a stated loadout now covers, with its classes: what the renderer asks main to file. `asked`
 * (filing keys) are left out: an answer that still lists one pending must not be asked again in a loop.
 */
export function filings(state: LoadoutGearState, intervals: readonly ComboInterval[], asked: ReadonlySet<string> = new Set()): Filing[] {
  const out: Filing[] = []
  for (const p of state.pending) {
    const classes = statedClassesAt(intervals, p.at)
    if (classes !== null && !asked.has(filingKey({ at: p.at, classes }))) out.push({ at: p.at, classes })
  }
  return out
}

/** The filed loadouts in label order, as the Loadouts list draws them. */
export function loadoutsByLabel(state: LoadoutGearState): LoadoutGear[] {
  return [...state.loadouts].sort((a, b) => loadoutLabel(a.classes).localeCompare(loadoutLabel(b.classes)))
}

/** The key an item is matched on across the export and the Inventory tab: its name with its ` +N`, lowercased. */
export function gearItemKey(name: string): string {
  let base = name.trim()
  if (base.endsWith(' (Exaltation)')) base = base.slice(0, -' (Exaltation)'.length)
  if (base.endsWith('*')) base = base.slice(0, -1)
  const tier = / \+(\d+)$/.exec(base)
  const n = tier === null ? 0 : Number.parseInt(tier[1], 10)
  if (tier !== null) base = base.slice(0, tier.index)
  return (n === 0 ? base : `${base} +${String(n)}`).toLowerCase()
}

/** One loadout an item is worn in. */
export interface LoadoutTag {
  key: string
  label: string
  /** the snapshot's export time */
  at: number
  /** the slots it is worn in there (`primary`, `ear1`, …) */
  slots: string[]
}

/** item key (`gearItemKey`) -> the loadouts wearing it, in the loadouts' label order. */
export function loadoutTags(state: LoadoutGearState): ReadonlyMap<string, readonly LoadoutTag[]> {
  const out = new Map<string, LoadoutTag[]>()
  for (const l of loadoutsByLabel(state)) {
    const key = loadoutKey(l.classes)
    const label = loadoutLabel(l.classes)
    for (const s of l.slots) {
      const item = gearItemKey(s.name)
      const tags = out.get(item) ?? []
      const mine = tags.find((t) => t.key === key)
      if (mine === undefined) tags.push({ key, label, at: l.at, slots: [s.slot] })
      else mine.slots.push(s.slot)
      out.set(item, tags)
    }
  }
  return out
}

// THE IN-GAME MAP PACK (owner, 2026-12-27: "generate a 'Community edition' map like the default map ... in game they
// could select a map that has all our stuff"). Writes `<eqRoot>\maps\Community-Edition`: the player's own default maps
// with the app's marks (shared/mapMarkers.ts) added on the game's three layer buttons.
//
// WHAT A ZONE'S FILES HOLD. The lines and labels of the game's DEFAULT map, layer for layer, read from the player's disk
// now, and our marks on layer 1 (getting around), 2 (mobs) and 3 (town). Never another pack's lines or labels: those are
// their author's. Every zone the client has gets files, marked or not, and always all four: live EverQuest falls back to
// its default map for one a pack lacks, and nothing here leans on EQ Legends doing the same (docs: MAP_FILES.md).
// TWO SETS, one a look (shared/mapInk.ts): `Community-Edition`, whose walls are the game's to the byte, and `Community-Edition-Dark`,
// the same maps with every colour lifted for the game's dark map window. A run writes the one it was asked for and never the other.
// SYMBOLS are `L` lines, the only drawing the format has. They live in our folder only: the base is read from the default
// maps on every run and the app never reads its own pack, so a symbol is never taken for a wall and never piles up.
// WHAT THE PLAYER SWITCHES OFF (the Cartographer tab) never reaches this file as a mark; the game's zone-line labels are the
// one kind taken off here, since they are the game's; asked zone by zone (shared/packLevels.ts), as the window asked for its marks.
//
// WHAT IT MAY TOUCH: that set's one folder, and in it only files its mark file (packFolder.ts) lists with the hash the app wrote.
// A folder of the name without the mark, or a link, is refused. A file the player changed since (the game's own Save Map
// writes there) or added stays as it is and is reported.
//
// No Electron: the game folder and the disk calls are passed in, so tests/communityPack.test.mts drives it in a temp folder.

import { lstat, mkdir, readFile, rmdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_KINDS,
  isMarkerKind,
  noCounts,
  type MapMarker,
  type MarkerKind,
  type PackCounts,
  type PackRefusal,
  type PackRequest,
  type PackResult,
  type PackZone
} from '../../shared/mapMarkers'
import { inkRun, isMapLook, type MapLook } from '../../shared/mapInk'
import { onMap } from '../../shared/mapLoc'
import { isSwitchedLine, packDrawing, type PackDrawOpts } from '../../shared/packLabels'
import { isOnAt, levelsWithOwn, parseLevels } from '../../shared/packLevels'
import type { MapLayer, ZoneShort } from '../../shared/maps'
import { type GameFileIo, nodeGameFileIo, stampOf } from '../macros/gameFileSend'
import { isSafePackId } from '../security'
import { PACK_FOLDERS, PACK_MARK_FILE, errCode, exists, isLocked, newMark, parseMark, patiently, type PackMark } from './packFolder'
import { defaultIndex, isFolder, packStems, readBase } from './packStatus'
import { MAPS_SUBDIR, type PackIndex } from './packs'
import { LEGEND_LAYER, computeBounds, parseMapText, type MapParseResult, type MapRawLines } from './parseMap'
import { formatMap } from './writeMap'

const LAYERS: readonly MapLayer[] = [0, 1, 2, 3]

// ---- the request, which came from a window ---------------------------------------------------------

const MAX_ZONES = 1000
const MAX_MARKERS = 2000
const MAX_COORD = 1_000_000

const isCoord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORD

/** Kinds a mark may be: the game's own zone lines are never one. */
const isAdded = (k: unknown): k is MarkerKind => isMarkerKind(k) && k !== 'zoneline'

const isAddedList = (raw: unknown): raw is MarkerKind[] => Array.isArray(raw) && raw.every(isAdded)

function safeMarker(raw: unknown): MapMarker | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, also = [], x, y, z, label } = raw as Partial<MapMarker>
  if (!isAdded(kind) || !isCoord(x) || !isCoord(y) || typeof label !== 'string') return null
  if (z !== undefined && !isCoord(z)) return null
  if (!isAddedList(also)) return null
  return { kind, x, y, label: label.slice(0, 200), ...(also.length > 0 && { also }), ...(z !== undefined && { z }) }
}

/** The request as zones and marks, or null when any of it is not one. */
export function safePackZones(raw: unknown): PackZone[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_ZONES) return null
  const out: PackZone[] = []
  for (const entry of raw as unknown[]) {
    const { zone, markers } = (entry ?? {}) as Partial<PackZone>
    if (!isSafePackId(zone) || !Array.isArray(markers) || markers.length > MAX_MARKERS) return null
    const safe = markers.map(safeMarker)
    if (safe.some((m) => m === null)) return null
    out.push({ zone: zone.toLowerCase(), markers: safe.filter((m) => m !== null) })
  }
  return out
}

/** The whole request checked, or null. */
export function safePackRequest(raw: unknown): PackRequest | null {
  const { zones, kinds, symbols, key, look = 'light', levels: own = {} } = (raw ?? {}) as Partial<PackRequest>
  const safe = safePackZones(zones)
  if (safe === null || !Array.isArray(kinds) || !kinds.every(isMarkerKind) || typeof symbols !== 'boolean' || typeof key !== 'string' || key.length > 64) return null
  if (!isMapLook(look)) return null
  const levels = parseLevels(own)
  return { zones: safe, kinds: [...new Set(kinds)], ...(levelsWithOwn(levels).length > 0 && { levels }), symbols, ...(look === 'dark' && { look }), key }
}

// ---- one zone's four files --------------------------------------------------------------------------

const NO_LINES: MapRawLines = { coords: [], rgb: [], count: 0 }

function joinLines(all: readonly MapRawLines[]): MapRawLines {
  const some = all.filter((l) => l.count > 0)
  if (some.length <= 1) return some[0] ?? NO_LINES
  return { coords: some.flatMap((l) => l.coords), rgb: some.flatMap((l) => l.rgb), count: some.reduce((n, l) => n + l.count, 0) }
}

/** The four files' text: the default map's layer as it is (its colours lifted in the dark set), its zone lines only when wanted, then our marks for that layer (shared/packLabels.ts). */
export function packTexts(parts: readonly MapParseResult[], markers: readonly MapMarker[], opts: PackDrawOpts): string[] {
  const { labels, lines } = packDrawing(parts.flatMap((p) => p.points), markers, opts)
  return LAYERS.map((layer) => {
    const base = parts.find((p) => p.layer === layer)?.lines ?? NO_LINES
    const walls = { ...base, rgb: inkRun(base.rgb, opts.look ?? 'light') }
    return formatMap(joinLines([walls, lines[layer]]), labels.filter((p) => p.layer === layer))
  })
}

export const packFileName = (zone: ZoneShort, layer: MapLayer): string => (layer === 0 ? `${zone}.txt` : `${zone}_${String(layer)}.txt`)

// ---- the folder -------------------------------------------------------------------------------------

export interface PackDeps {
  eqRoot: string
  io?: GameFileIo
  now?: () => number
}

/** What the run is for, kept in the mark: the kinds switched on, the symbols, and the marks' stamp. */
export type PackWant = Omit<PackRequest, 'zones'>
const DEFAULT_WANT: PackWant = { kinds: [...DEFAULT_KINDS], symbols: true, key: '' }

/** A lock and a folder that may not be written in look the same, so one answer names both; `patiently` has waited for a short lock. */
const writeRefusal = (err: unknown): PackRefusal => (isLocked(err) || errCode(err) === 'EROFS' ? 'no-permission' : 'write-failed')

/** The folder, ours and ready: made now with its mark, or found with it. */
async function openFolder(io: GameFileIo, dir: string): Promise<{ mark: PackMark; again: boolean } | PackRefusal> {
  const markPath = join(dir, PACK_MARK_FILE)
  try {
    const found = await lstat(dir)
    if (!found.isDirectory()) return 'foreign-folder'
    // Completely empty: a run cut short before its first file. Anything in it, and it is somebody's.
    if ((await io.list(dir)).length === 0) return await startFolder(io, dir)
    if (!(await io.isFile(markPath))) return 'foreign-folder'
    const mark = parseMark((await patiently(() => io.read(markPath))).toString('utf8'))
    return mark === null ? 'foreign-folder' : { mark, again: true }
  } catch (err) {
    if (isLocked(err)) return 'no-permission'
    // Something of that name is there but it, or its mark, could not be read as ours: leave it alone.
    if (errCode(err) !== 'ENOENT' || (await exists(dir))) return 'foreign-folder'
  }
  try {
    await mkdir(dir)
  } catch (err) {
    return writeRefusal(err)
  }
  return startFolder(io, dir)
}

/** Our mark in an empty folder, which makes it ours. */
async function startFolder(io: GameFileIo, dir: string): Promise<{ mark: PackMark; again: boolean } | PackRefusal> {
  const mark = newMark()
  try {
    await io.createNew(join(dir, PACK_MARK_FILE), markBytes(mark))
    return { mark, again: false }
  } catch (err) {
    // The folder is empty: rmdir takes only an empty one.
    await rmdir(dir).catch(() => undefined)
    return writeRefusal(err)
  }
}

const markBytes = (mark: PackMark): Buffer => Buffer.from(`${JSON.stringify(mark, null, 1)}\n`, 'utf8')

/** The writes of one run, and what became of each file. */
class PackRun {
  readonly kept: string[] = []
  readonly failed: string[] = []
  /** zones left as they were because the game's own map was empty: it may be writing it right now */
  readonly emptyBase: string[] = []
  /** of the files that are ours */
  bytes = 0
  private readonly named = new Set<string>()

  constructor(
    private readonly io: GameFileIo,
    private readonly dir: string,
    private readonly mark: PackMark
  ) {}

  saveMark(): Promise<void> {
    return patiently(() => this.io.replace(join(this.dir, PACK_MARK_FILE), markBytes(this.mark)))
  }

  /** 'new' when nothing is there, 'ours' when it is as the app wrote it, else 'theirs'. */
  private async holds(name: string): Promise<'new' | 'ours' | 'theirs'> {
    const path = join(this.dir, name)
    if (!(await exists(path))) return 'new'
    try {
      if (!(await this.io.isFile(path))) return 'theirs'
      return (this.mark.files[name] ?? []).includes(stampOf(await this.io.read(path))) ? 'ours' : 'theirs'
    } catch {
      return 'theirs'
    }
  }

  /** Write some files. The mark lists each new hash BEFORE its bytes land, so a run cut short leaves none that looks foreign. */
  async put(files: readonly { name: string; text: string }[]): Promise<void> {
    const todo: { name: string; bytes: Buffer; hash: string }[] = []
    for (const { name, text } of files) {
      this.named.add(name)
      const state = await this.holds(name)
      if (state === 'theirs') {
        this.kept.push(name)
        continue
      }
      const bytes = Buffer.from(text, 'latin1')
      const hash = stampOf(bytes)
      this.bytes += bytes.length
      if (state === 'ours' && this.mark.files[name][0] === hash && this.mark.files[name].length === 1) continue
      this.mark.files[name] = [hash, ...(this.mark.files[name] ?? [])]
      todo.push({ name, bytes, hash })
    }
    if (todo.length === 0) return
    await this.saveMark()
    for (const { name, bytes, hash } of todo) {
      try {
        await this.io.replace(join(this.dir, name), bytes)
        this.mark.files[name] = [hash]
      } catch {
        this.failed.push(name)
      }
    }
  }

  /** A zone whose map could not be read this time, or is empty (`empty`, its name), keeps the files it has. */
  leave(names: readonly string[], empty?: ZoneShort): void {
    for (const name of names) this.named.add(name)
    if (empty !== undefined && names.some((name) => Object.hasOwn(this.mark.files, name))) this.emptyBase.push(empty)
  }

  /** Take away the files of an earlier run this one no longer writes, as long as they are as the app wrote them. */
  async sweep(): Promise<void> {
    const keep: PackMark['files'] = {}
    for (const name of Object.keys(this.mark.files)) {
      if (this.named.has(name)) {
        keep[name] = this.mark.files[name]
        continue
      }
      // The names come back from a file: only a plain map name of ours is ever removed.
      const ours = isSafePackId(name) && name.toLowerCase().endsWith('.txt')
      const state = ours ? await this.holds(name) : 'new'
      if (state === 'theirs') this.kept.push(name)
      try {
        if (state === 'ours') await this.io.remove(join(this.dir, name))
      } catch {
        this.failed.push(name)
        keep[name] = this.mark.files[name]
      }
    }
    this.mark.files = keep
  }
}

// ---- the run ----------------------------------------------------------------------------------------

async function readParts(index: PackIndex, zone: ZoneShort): Promise<MapParseResult[]> {
  const parts: MapParseResult[] = []
  for (const layer of LAYERS) {
    const file = index.files.get(zone)?.get(layer)
    if (file !== undefined) parts.push(parseMapText(await readFile(join(index.pack.dir, file), 'latin1'), layer))
  }
  return parts
}

/** Count one zone's marks by kind, and the zone lines among the game's own labels in `parts`. */
function tally(counts: PackCounts, placed: readonly MapMarker[], parts: readonly MapParseResult[]): void {
  for (const m of placed) for (const k of [m.kind, ...(m.also ?? [])]) counts[k] += 1
  counts.zoneline += parts.flatMap((p) => p.points.filter((q) => isSwitchedLine(q.label, p.layer))).length
}

interface OpenPack {
  ok: true
  io: GameFileIo
  name: string
  dir: string
  index: PackIndex
  mark: PackMark
  again: boolean
}

/** The game's own maps found and our folder opened, or why not. */
async function openPack({ eqRoot, io = nodeGameFileIo }: PackDeps, look: MapLook = 'light'): Promise<OpenPack | Extract<PackResult, { ok: false }>> {
  const mapsDir = join(eqRoot, MAPS_SUBDIR)
  const name = PACK_FOLDERS[look]
  const dir = join(mapsDir, name)
  if (eqRoot === '' || !(await isFolder(mapsDir))) return { ok: false, reason: 'no-maps-folder', dir: mapsDir }
  const index = defaultIndex(mapsDir)
  if (index === null) return { ok: false, reason: 'no-game-maps', dir: mapsDir }
  const folder = await openFolder(io, dir)
  return typeof folder === 'string' ? { ok: false, reason: folder, dir } : { ok: true, io, name, dir, index, ...folder }
}

/** Write the pack for every zone the game has a map for. Never throws. */
export async function generatePack(zones: readonly PackZone[], deps: PackDeps, want: PackWant = DEFAULT_WANT): Promise<PackResult> {
  const open = await openPack(deps, want.look)
  if (!open.ok) return open
  const { io, name, dir, index, mark, again } = open

  const wanted = packStems(deps.eqRoot, index)
  const markers = new Map(zones.map((z) => [z.zone, z.markers]))
  // "Not finished" until it is: a run cut short must not be read as the pack the player asked for.
  mark.made = null
  const run = new PackRun(io, dir, mark)
  const counts = noCounts()
  let [written, offMap] = [0, 0]
  try {
    // before the maps are read: a change during the run then shows as a difference, never as none
    const base = (await readBase(deps.eqRoot, index)).stamp
    for (const zone of wanted) {
      const names = LAYERS.map((layer) => packFileName(zone, layer))
      let parts: MapParseResult[]
      try {
        parts = await readParts(index, zone)
      } catch {
        run.leave(names)
        run.failed.push(names[0])
        continue
      }
      if (!parts.some((p) => p.lines.count > 0)) {
        run.leave(names, zone)
        continue
      }
      const bounds = computeBounds(parts.filter((p) => p.layer !== LEGEND_LAYER))
      const here = markers.get(zone) ?? []
      const placed = here.filter((m) => onMap(m, bounds))
      markers.delete(zone)
      offMap += here.length - placed.length
      const zoneLines = isOnAt(want, zone, 'zoneline')
      tally(counts, placed, zoneLines ? parts : [])
      await run.put(packTexts(parts, placed, { zoneLines, bounds: want.symbols ? bounds : undefined, look: want.look }).map((text, i) => ({ name: names[i], text })))
      written += 1
    }
    await run.sweep()
    if (run.failed.length === 0) mark.made = { at: (deps.now ?? Date.now)(), kinds: want.kinds, ...(want.levels && { levels: want.levels }), symbols: want.symbols, key: want.key, base, zones: written, counts, bytes: run.bytes, kept: run.kept }
    await run.saveMark()
  } catch (err) {
    return { ok: false, reason: writeRefusal(err), dir }
  }
  const noMap = [...markers.values()].reduce((n, m) => n + m.length, 0)
  return { ok: true, name, dir, again, zones: written, counts, offMap, noMap, kept: run.kept, failed: run.failed, emptyBase: run.emptyBase }
}

// ---- one run at a time --------------------------------------------------------------------------------

let running = false
export const packRunning = (): boolean => running

/** A window's request, checked and written; 'busy' while another run is under way. */
export async function runPack(raw: unknown, deps: PackDeps): Promise<PackResult> {
  const request = safePackRequest(raw)
  if (request === null) return { ok: false, reason: 'bad-request' }
  if (running) return { ok: false, reason: 'busy' }
  running = true
  try {
    return await generatePack(request.zones, deps, request)
  } finally {
    running = false
  }
}

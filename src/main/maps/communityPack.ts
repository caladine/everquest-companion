// THE IN-GAME MAP PACK (owner, 2026-12-27: "generate a 'Community edition' map like the default map ... in game they
// could select a map that has all our stuff"). Writes `<eqRoot>\maps\Community-Edition`: the player's own default maps
// with the app's marks (shared/mapMarkers.ts) added on the game's three layer buttons.
//
// WHAT A ZONE'S FILES HOLD. The lines and labels of the game's DEFAULT map, layer for layer, read from the player's disk
// now, and our marks on layer 1 (getting around), 2 (mobs) and 3 (town). Never another pack's lines or labels: those are
// their author's. Every zone the client has gets files, marked or not, and always all four: live EverQuest falls back to
// its default map for one a pack lacks, and nothing here leans on EQ Legends doing the same (docs: MAP_FILES.md).
// SYMBOLS are `L` lines, the only drawing the format has. They live in our folder only: the base is read from the default
// maps on every run and the app never reads its own pack, so a symbol is never taken for a wall and never piles up.
// WHAT THE PLAYER SWITCHES OFF (the Cartographer tab) never reaches this file as a mark; the game's zone-line labels are the
// one kind taken off here, since they are the game's.
//
// WHAT IT MAY TOUCH: that one folder, and in it only files its mark file (packFolder.ts) lists with the hash the app wrote.
// A folder of the name without the mark, or a link, is refused. A file the player changed since (the game's own Save Map
// writes there) or added stays as it is and is reported.
//
// No Electron: the game folder and the disk calls are passed in, so tests/communityPack.test.mts drives it in a temp folder.

import { lstat, mkdir, readFile, rmdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_KINDS,
  PACK_STYLES,
  isMarkerKind,
  noCounts,
  symbolReach,
  type MapMarker,
  type MarkerKind,
  type PackCounts,
  type PackRefusal,
  type PackRequest,
  type PackResult,
  type PackStatus,
  type PackZone
} from '../../shared/mapMarkers'
import { onMap } from '../../shared/mapLoc'
import type { MapBounds, MapLayer, MapPoint, ZoneShort } from '../../shared/maps'
import { isCrossingLabel } from '../../shared/zoneTravel'
import { type GameFileIo, nodeGameFileIo, stampOf } from '../macros/gameFileSend'
import { isSafePackId } from '../security'
import { clientZonesIn } from './clientZones'
import { PACK_FOLDER, PACK_MARK_FILE, newMark, parseMark, type PackMark } from './packFolder'
import { DEFAULT_PACK_ID, DEFAULT_PACK_NAME, MAPS_SUBDIR, indexPackDir, type PackIndex } from './packs'
import { LEGEND_LAYER, computeBounds, parseMapText, type MapParseResult, type MapRawLines } from './parseMap'
import { formatMap, mapLabel } from './writeMap'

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
  const { zones, kinds, symbols, key } = (raw ?? {}) as Partial<PackRequest>
  const safe = safePackZones(zones)
  if (safe === null || !Array.isArray(kinds) || !kinds.every(isMarkerKind) || typeof symbols !== 'boolean' || typeof key !== 'string' || key.length > 64) return null
  return { zones: safe, kinds: [...new Set(kinds)], symbols, key }
}

// ---- one zone's four files --------------------------------------------------------------------------

/** How many names one spot spells out before "+N". */
const STACK_NAMES = 3

/** The marks by spot: marks on the very same one share a label, or the game draws them over each other. */
function bySpot(markers: readonly MapMarker[]): MapMarker[][] {
  const by = new Map<string, MapMarker[]>()
  for (const m of markers) {
    const key = `${String(Math.round(m.x))},${String(Math.round(m.y))}`
    by.set(key, [...(by.get(key) ?? []), m])
  }
  return [...by.values()]
}

const kindsOf = (here: readonly MapMarker[]): MarkerKind[] => [...new Set(here.flatMap((m) => [m.kind, ...(m.also ?? [])]))]

/** One spot's symbols, centred on it exactly, each in its kind's colour. */
function symbolLines(here: readonly MapMarker[], reach: number): MapRawLines {
  const out: MapRawLines = { coords: [], rgb: [], count: 0 }
  const { x, y, z = 0 } = here[0]
  for (const kind of kindsOf(here)) {
    const { shape = [], rgb } = PACK_STYLES[kind]
    shape.forEach(([ax, ay], i) => {
      const [bx, by] = shape[(i + 1) % shape.length]
      out.coords.push(x + ax * reach, y + ay * reach, z, x + bx * reach, y + by * reach, z)
      out.rgb.push(...rgb)
      out.count += 1
    })
  }
  return out
}

/** The marks of one layer as points. With symbols (`reach` over 0) a label stands just right of its own, so neither hides the other. */
function markPoints(spots: readonly MapMarker[][], reach: number): Omit<MapPoint, 'layer' | 'display'>[] {
  return spots.map((here) => {
    const { y, z, kind } = here[0]
    const x = here[0].x + (kindsOf(here).some((k) => PACK_STYLES[k].shape !== undefined) ? 1.4 * reach : 0)
    const { rgb, size } = PACK_STYLES[kind]
    const names = [...new Set(here.map((m) => m.label))]
    const more = names.length > STACK_NAMES ? ` +${String(names.length - STACK_NAMES)}` : ''
    // A height nobody stated is written 0, as the map packs do.
    return { x, y, z: z ?? 0, r: rgb[0], g: rgb[1], b: rgb[2], size, label: mapLabel(`${names.slice(0, STACK_NAMES).join(' / ')}${more}`) }
  })
}

const NO_LINES: MapRawLines = { coords: [], rgb: [], count: 0 }

function joinLines(all: readonly MapRawLines[]): MapRawLines {
  const some = all.filter((l) => l.count > 0)
  if (some.length <= 1) return some[0] ?? NO_LINES
  return { coords: some.flatMap((l) => l.coords), rgb: some.flatMap((l) => l.rgb), count: some.reduce((n, l) => n + l.count, 0) }
}

export interface PackTextOpts {
  /** keep the game's own zone-line labels */
  zoneLines: boolean
  /** the map's extent, to size symbols by; undefined draws none */
  bounds: MapBounds | undefined
}

/** The four files' text: the default map's layer, its zone lines only when wanted, then our marks for that layer. */
export function packTexts(parts: readonly MapParseResult[], markers: readonly MapMarker[], { zoneLines, bounds }: PackTextOpts): string[] {
  const reach = bounds === undefined ? 0 : symbolReach(bounds)
  return LAYERS.map((layer) => {
    const base = parts.find((p) => p.layer === layer)
    const spots = bySpot(markers.filter((m) => PACK_STYLES[m.kind].layer === layer))
    const symbols = reach > 0 ? spots.map((here) => symbolLines(here, reach)) : []
    const theirs = (base?.points ?? []).filter((p) => zoneLines || !isCrossingLabel(p.label))
    return formatMap(joinLines([base?.lines ?? NO_LINES, ...symbols]), [...theirs, ...markPoints(spots, reach)])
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

const errCode = (err: unknown): string => (err as NodeJS.ErrnoException | null)?.code ?? ''
const writeRefusal = (err: unknown): PackRefusal => (['EACCES', 'EPERM', 'EROFS'].includes(errCode(err)) ? 'no-permission' : 'write-failed')

/** The folder, ours and ready: made now with its mark, or found with it. */
async function openFolder(io: GameFileIo, dir: string): Promise<{ mark: PackMark; again: boolean } | PackRefusal> {
  const markPath = join(dir, PACK_MARK_FILE)
  try {
    const found = await lstat(dir)
    if (!found.isDirectory()) return 'foreign-folder'
    if (!(await io.isFile(markPath))) return 'foreign-folder'
    const mark = parseMark((await io.read(markPath)).toString('utf8'))
    return mark === null ? 'foreign-folder' : { mark, again: true }
  } catch (err) {
    // Something of that name is there but it, or its mark, could not be read as ours: leave it alone.
    if (errCode(err) !== 'ENOENT' || (await exists(dir))) return 'foreign-folder'
  }
  try {
    await mkdir(dir)
  } catch (err) {
    return writeRefusal(err)
  }
  const mark = newMark()
  try {
    await io.createNew(markPath, markBytes(mark))
    return { mark, again: false }
  } catch (err) {
    // The folder this call made is empty: rmdir takes only an empty one.
    await rmdir(dir).catch(() => undefined)
    return writeRefusal(err)
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path)
    return true
  } catch (err) {
    return errCode(err) !== 'ENOENT'
  }
}

const markBytes = (mark: PackMark): Buffer => Buffer.from(`${JSON.stringify(mark, null, 1)}\n`, 'utf8')

/** The writes of one run, and what became of each file. */
class PackRun {
  readonly kept: string[] = []
  readonly failed: string[] = []
  private readonly named = new Set<string>()

  constructor(
    private readonly io: GameFileIo,
    private readonly dir: string,
    private readonly mark: PackMark
  ) {}

  private saveMark(): Promise<void> {
    return this.io.replace(join(this.dir, PACK_MARK_FILE), markBytes(this.mark))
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

  /** A zone that could not be read this time keeps the files it has. */
  leave(names: readonly string[]): void {
    for (const name of names) this.named.add(name)
  }

  /** Take away the files of an earlier run this one no longer writes, as long as they are as the app wrote them. */
  async finish(): Promise<void> {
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
    await this.saveMark()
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

const isFolder = (path: string): Promise<boolean> => stat(path).then((s) => s.isDirectory(), () => false)

/** The zones a pack covers: the game's maps, cut to those the client has a zone file for when that can be told. */
function packStems(eqRoot: string, index: PackIndex): ZoneShort[] {
  const stems = [...index.files.keys()].filter(isSafePackId)
  return (clientZonesIn(eqRoot, stems) ?? stems).sort()
}

const defaultIndex = (mapsDir: string): PackIndex | null => indexPackDir(mapsDir, { id: DEFAULT_PACK_ID, name: DEFAULT_PACK_NAME, dir: mapsDir, origin: 'game' })

/** The zone lines the game's own maps label, over the zones a pack covers. Labels only, so no line geometry is parsed. */
async function countZoneLines(eqRoot: string, mapsDir: string): Promise<number> {
  const index = defaultIndex(mapsDir)
  if (index === null) return 0
  let n = 0
  for (const zone of packStems(eqRoot, index)) {
    for (const file of index.files.get(zone)?.values() ?? []) {
      const text = await readFile(join(mapsDir, file), 'latin1').catch(() => '')
      const points = text.match(/^P[^\r\n]*/gm) ?? []
      n += parseMapText(points.join('\n'), 0).points.filter((p) => isCrossingLabel(p.label)).length
    }
  }
  return n
}

/** Whose folder it is, and the last run when it is ours. A pack from before the runs were kept was the default kinds, words only. */
async function folderState(dir: string): Promise<Pick<PackStatus, 'state' | 'made'>> {
  if (!(await exists(dir))) return { state: 'none' }
  try {
    const markPath = join(dir, PACK_MARK_FILE)
    const mark = (await lstat(dir)).isDirectory() ? parseMark(await readFile(markPath, 'utf8')) : null
    if (mark === null) return { state: 'foreign' }
    if (mark.made === undefined) return { state: 'ours', made: { at: Math.round((await stat(markPath)).mtimeMs), kinds: [...DEFAULT_KINDS], symbols: false } }
    return { state: 'ours', ...(mark.made === null ? {} : { made: mark.made }) }
  } catch {
    return { state: 'foreign' }
  }
}

/** What is on disk now, for the Cartographer tab. Reads only. */
export async function packStatus(eqRoot: string): Promise<PackStatus> {
  const mapsDir = join(eqRoot, MAPS_SUBDIR)
  const dir = join(mapsDir, PACK_FOLDER)
  if (eqRoot === '' || !(await isFolder(mapsDir))) return { state: 'no-maps', name: PACK_FOLDER, dir: mapsDir, zoneLines: 0 }
  const [found, zoneLines] = await Promise.all([folderState(dir), countZoneLines(eqRoot, mapsDir)])
  return { ...found, name: PACK_FOLDER, dir, zoneLines }
}

/** Count one zone's marks by kind, and the zone lines among the game's own labels in `parts`. */
function tally(counts: PackCounts, placed: readonly MapMarker[], parts: readonly MapParseResult[]): void {
  for (const m of placed) for (const k of [m.kind, ...(m.also ?? [])]) counts[k] += 1
  counts.zoneline += parts.flatMap((p) => p.points).filter((p) => isCrossingLabel(p.label)).length
}

interface OpenPack {
  ok: true
  io: GameFileIo
  dir: string
  index: PackIndex
  mark: PackMark
  again: boolean
}

/** The game's own maps found and our folder opened, or why not. */
async function openPack({ eqRoot, io = nodeGameFileIo }: PackDeps): Promise<OpenPack | Extract<PackResult, { ok: false }>> {
  const mapsDir = join(eqRoot, MAPS_SUBDIR)
  const dir = join(mapsDir, PACK_FOLDER)
  if (eqRoot === '' || !(await isFolder(mapsDir))) return { ok: false, reason: 'no-maps-folder', dir: mapsDir }
  const index = defaultIndex(mapsDir)
  if (index === null) return { ok: false, reason: 'no-game-maps', dir: mapsDir }
  const folder = await openFolder(io, dir)
  return typeof folder === 'string' ? { ok: false, reason: folder, dir } : { ok: true, io, dir, index, ...folder }
}

/** Write the pack for every zone the game has a map for. Never throws. */
export async function generatePack(zones: readonly PackZone[], deps: PackDeps, want: PackWant = DEFAULT_WANT): Promise<PackResult> {
  const open = await openPack(deps)
  if (!open.ok) return open
  const { io, dir, index, mark, again } = open

  const wanted = packStems(deps.eqRoot, index)
  const zoneLines = want.kinds.includes('zoneline')
  const markers = new Map(zones.map((z) => [z.zone, z.markers]))
  // "Not finished" until it is: a run cut short must not be read as the pack the player asked for.
  mark.made = null
  const run = new PackRun(io, dir, mark)
  const counts = noCounts()
  let [written, offMap] = [0, 0]
  try {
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
      if (!parts.some((p) => p.lines.count > 0)) continue
      const bounds = computeBounds(parts.filter((p) => p.layer !== LEGEND_LAYER))
      const here = markers.get(zone) ?? []
      const placed = here.filter((m) => onMap(m, bounds))
      markers.delete(zone)
      offMap += here.length - placed.length
      tally(counts, placed, zoneLines ? parts : [])
      await run.put(packTexts(parts, placed, { zoneLines, bounds: want.symbols ? bounds : undefined }).map((text, i) => ({ name: names[i], text })))
      written += 1
    }
    if (run.failed.length === 0) mark.made = { at: (deps.now ?? Date.now)(), kinds: want.kinds, symbols: want.symbols, key: want.key, zones: written, counts }
    await run.finish()
  } catch (err) {
    return { ok: false, reason: writeRefusal(err), dir }
  }
  const noMap = [...markers.values()].reduce((n, m) => n + m.length, 0)
  return { ok: true, name: PACK_FOLDER, dir, again, zones: written, counts, offMap, noMap, kept: run.kept, failed: run.failed }
}

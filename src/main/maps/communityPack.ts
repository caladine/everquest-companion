// THE IN-GAME MAP PACK (owner, 2026-12-27: "generate a 'Community edition' map like the default map ... in game they
// could select a map that has all our stuff"). Writes `<eqRoot>\maps\Community-Edition`: the player's own default maps
// with the app's marks (shared/mapMarkers.ts) added on the game's three layer buttons.
//
// WHAT A ZONE'S FILES HOLD. The lines and labels of the game's DEFAULT map, layer for layer, read from the player's disk
// now, and our marks on layer 1 (getting around), 2 (mobs) and 3 (town). Never another pack's lines or labels: those are
// their author's. Every zone the client has gets files, marked or not, and always all four: whether the game falls back
// to its default map for a file a pack lacks is not known, so nothing leans on it.
//
// WHAT IT MAY TOUCH: that one folder, and in it only files its mark file (packFolder.ts) lists with the hash the app wrote.
// A folder of the name without the mark, or a link, is refused. A file the player changed since (the game's own Save Map
// writes there) or added stays as it is and is reported.
//
// No Electron: the game folder and the disk calls are passed in, so tests/communityPack.test.mts drives it in a temp folder.

import { lstat, mkdir, readFile, rmdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { MARKER_KINDS, PACK_STYLES, noCounts, type MapMarker, type PackRefusal, type PackResult, type PackZone } from '../../shared/mapMarkers'
import { onMap } from '../../shared/mapLoc'
import type { MapLayer, MapPoint, ZoneShort } from '../../shared/maps'
import { type GameFileIo, nodeGameFileIo, stampOf } from '../macros/gameFileSend'
import { isSafePackId } from '../security'
import { clientZonesIn } from './clientZones'
import { PACK_FOLDER, PACK_MARK_FILE, newMark, parseMark, type PackMark } from './packFolder'
import { DEFAULT_PACK_ID, DEFAULT_PACK_NAME, MAPS_SUBDIR, indexPackDir, type PackIndex } from './packs'
import { LEGEND_LAYER, computeBounds, parseMapText, type MapParseResult } from './parseMap'
import { formatMap, mapLabel } from './writeMap'

const LAYERS: readonly MapLayer[] = [0, 1, 2, 3]

// ---- the request, which came from a window ---------------------------------------------------------

const MAX_ZONES = 1000
const MAX_MARKERS = 2000
const MAX_COORD = 1_000_000

const isCoord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORD

function safeMarker(raw: unknown): MapMarker | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, x, y, z, label } = raw as Partial<MapMarker>
  if (kind === undefined || !MARKER_KINDS.includes(kind) || !isCoord(x) || !isCoord(y) || typeof label !== 'string') return null
  if (z !== undefined && !isCoord(z)) return null
  return { kind, x, y, ...(z === undefined ? {} : { z }), label: label.slice(0, 200) }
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

// ---- one zone's four files --------------------------------------------------------------------------

/** How many names one spot spells out before "+N". */
const STACK_NAMES = 3

/** The marks of one layer as points. Marks on the very same spot share one label, or the game draws them over each other. */
function markPoints(markers: readonly MapMarker[]): Omit<MapPoint, 'layer' | 'display'>[] {
  const by = new Map<string, MapMarker[]>()
  for (const m of markers) {
    const key = `${String(Math.round(m.x))},${String(Math.round(m.y))}`
    by.set(key, [...(by.get(key) ?? []), m])
  }
  return [...by.values()].map((here) => {
    const { x, y, z, kind } = here[0]
    const { rgb, size } = PACK_STYLES[kind]
    const names = [...new Set(here.map((m) => m.label))]
    const more = names.length > STACK_NAMES ? ` +${String(names.length - STACK_NAMES)}` : ''
    // A height nobody stated is written 0, as the map packs do.
    return { x, y, z: z ?? 0, r: rgb[0], g: rgb[1], b: rgb[2], size, label: mapLabel(`${names.slice(0, STACK_NAMES).join(' / ')}${more}`) }
  })
}

const NO_LINES = { coords: [], rgb: [], count: 0 }

/** The four files' text: the default map's layer, then our marks for that layer. */
export function packTexts(parts: readonly MapParseResult[], markers: readonly MapMarker[]): string[] {
  return LAYERS.map((layer) => {
    const base = parts.find((p) => p.layer === layer)
    const ours = markPoints(markers.filter((m) => PACK_STYLES[m.kind].layer === layer))
    return formatMap(base?.lines ?? NO_LINES, [...(base?.points ?? []), ...ours])
  })
}

export const packFileName = (zone: ZoneShort, layer: MapLayer): string => (layer === 0 ? `${zone}.txt` : `${zone}_${String(layer)}.txt`)

// ---- the folder -------------------------------------------------------------------------------------

export interface PackDeps {
  eqRoot: string
  io?: GameFileIo
}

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

/** Write the pack for every zone the game has a map for. Never throws. */
export async function generatePack(zones: readonly PackZone[], deps: PackDeps): Promise<PackResult> {
  const io = deps.io ?? nodeGameFileIo
  const mapsDir = join(deps.eqRoot, MAPS_SUBDIR)
  const dir = join(mapsDir, PACK_FOLDER)
  if (deps.eqRoot === '' || !(await isFolder(mapsDir))) return { ok: false, reason: 'no-maps-folder', dir: mapsDir }
  const index = indexPackDir(mapsDir, { id: DEFAULT_PACK_ID, name: DEFAULT_PACK_NAME, dir: mapsDir, origin: 'game' })
  if (index === null) return { ok: false, reason: 'no-game-maps', dir: mapsDir }
  const folder = await openFolder(io, dir)
  if (typeof folder === 'string') return { ok: false, reason: folder, dir }

  const stems = [...index.files.keys()].filter(isSafePackId)
  const wanted = (clientZonesIn(deps.eqRoot, stems) ?? stems).sort()
  const markers = new Map(zones.map((z) => [z.zone, z.markers]))
  const run = new PackRun(io, dir, folder.mark)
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
      for (const m of placed) counts[m.kind] += 1
      await run.put(packTexts(parts, placed).map((text, i) => ({ name: names[i], text })))
      written += 1
    }
    await run.finish()
  } catch (err) {
    return { ok: false, reason: writeRefusal(err), dir }
  }
  const noMap = [...markers.values()].reduce((n, m) => n + m.length, 0)
  return { ok: true, name: PACK_FOLDER, dir, again: folder.again, zones: written, counts, offMap, noMap, kept: run.kept, failed: run.failed }
}

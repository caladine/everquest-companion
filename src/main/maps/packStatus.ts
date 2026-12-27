// What the Cartographer tab is told of the in-game map pack: the game's default maps it is made from, and the pack on
// disk. Reads only. The writer is communityPack.ts, which shares the zone list (`packStems`) and the stamp (`readBase`).

import { createHash } from 'node:crypto'
import { lstat, readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { DEFAULT_KINDS, type PackStatus } from '../../shared/mapMarkers'
import type { MapLayer, ZoneShort } from '../../shared/maps'
import { isZoneLineLabel } from '../../shared/zoneTravel'
import { isSafePackId } from '../security'
import { clientZonesIn } from './clientZones'
import { PACK_FOLDER, PACK_MARK_FILE, exists, isLocked, parseMark, patiently } from './packFolder'
import { DEFAULT_PACK_ID, DEFAULT_PACK_NAME, MAPS_SUBDIR, indexPackDir, type PackIndex } from './packs'
import { parseMapLabels } from './parseMap'

export const isFolder = (path: string): Promise<boolean> => stat(path).then((s) => s.isDirectory(), () => false)

export const defaultIndex = (mapsDir: string): PackIndex | null => indexPackDir(mapsDir, { id: DEFAULT_PACK_ID, name: DEFAULT_PACK_NAME, dir: mapsDir, origin: 'game' })

/** The zones a pack covers: the game's maps, cut to those the client has a zone file for when that can be told. */
export function packStems(eqRoot: string, index: PackIndex): ZoneShort[] {
  const stems = [...index.files.keys()].filter(isSafePackId)
  return (clientZonesIn(eqRoot, stems) ?? stems).sort()
}

/** Does "Zone lines" switch this label? Only on the game's buttons 1 to 3: the Base button is the game's map as it is. */
export const isSwitchedLine = (label: string, layer: MapLayer): boolean => layer > 0 && isZoneLineLabel(label)

/** The game's own maps, as far as a pack depends on them. */
export interface PackBase {
  /** sha256 over the files' names and bytes */
  stamp: string
  bytes: number
  /** the zone-line labels the switch takes off */
  zoneLines: number
}

let lastBase: { key: string; base: Promise<PackBase> } | null = null

async function hashBase(dir: string, files: readonly { name: string; layer: MapLayer }[]): Promise<PackBase> {
  const hash = createHash('sha256')
  let [bytes, zoneLines] = [0, 0]
  for (const { name, layer } of files) {
    const data = await readFile(join(dir, name)).catch(() => Buffer.alloc(0))
    hash.update(`${name.toLowerCase()}:${String(data.length)}\n`).update(data)
    bytes += data.length
    if (layer > 0) zoneLines += parseMapLabels(data.toString('latin1'), layer).filter((p) => isSwitchedLine(p.label, layer)).length
  }
  return { stamp: hash.digest('hex'), bytes, zoneLines }
}

/**
 * The stamp of the default maps a pack is made from. By content, since a game start may rewrite the files with the same
 * text; the reading (80 MB) is done again only when a name, a size or a time changed.
 */
export async function readBase(eqRoot: string, index: PackIndex): Promise<PackBase> {
  const { dir } = index.pack
  const files = packStems(eqRoot, index).flatMap((zone) => [...(index.files.get(zone) ?? [])].map(([layer, name]) => ({ name, layer })))
  const seen = await Promise.all(files.map(({ name }) => stat(join(dir, name)).then((s) => `${name}:${String(s.size)}:${String(s.mtimeMs)}`, () => `${name}:-`)))
  const key = `${dir}\n${seen.join('\n')}`
  if (lastBase?.key !== key) lastBase = { key, base: hashBase(dir, files) }
  return lastBase.base
}

/** Whose folder it is, and the last run when it is ours. A pack from before the runs were kept was the default kinds, words only. */
async function folderState(dir: string): Promise<Pick<PackStatus, 'state' | 'made'>> {
  if (!(await exists(dir))) return { state: 'none' }
  try {
    if (!(await lstat(dir)).isDirectory()) return { state: 'foreign' }
    // empty: what a run cut short before its first file leaves, and the writer takes it
    if ((await readdir(dir)).length === 0) return { state: 'none' }
    const markPath = join(dir, PACK_MARK_FILE)
    const mark = parseMark(await patiently(() => readFile(markPath, 'utf8')))
    if (mark === null) return { state: 'foreign' }
    if (mark.made === undefined) return { state: 'ours', made: { at: Math.round((await stat(markPath)).mtimeMs), kinds: [...DEFAULT_KINDS], symbols: false } }
    return { state: 'ours', ...(mark.made === null ? {} : { made: mark.made }) }
  } catch (err) {
    return { state: isLocked(err) ? 'locked' : 'foreign' }
  }
}

/** What is on disk now, for the Cartographer tab. `running`: a run is writing it, asked before the look, so an end is never missed. */
export async function packStatus(eqRoot: string, running = false): Promise<PackStatus> {
  const mapsDir = join(eqRoot, MAPS_SUBDIR)
  const dir = join(mapsDir, PACK_FOLDER)
  if (eqRoot === '' || !(await isFolder(mapsDir))) return { state: 'no-maps', name: PACK_FOLDER, dir: mapsDir, zoneLines: 0, base: '', baseBytes: 0, running }
  const index = defaultIndex(mapsDir)
  const [found, base] = await Promise.all([folderState(dir), index === null ? { stamp: '', bytes: 0, zoneLines: 0 } : readBase(eqRoot, index)])
  return { ...found, name: PACK_FOLDER, dir, zoneLines: base.zoneLines, base: base.stamp, baseBytes: base.bytes, running }
}

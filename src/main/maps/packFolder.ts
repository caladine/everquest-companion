// The in-game map pack's own folder: its name, and how the app knows a folder of that name is its own. Apart from the
// writer (communityPack.ts) because pack discovery (packs.ts) asks too: the Maps tab draws these marks itself, so it never
// reads the pack back as if another author had drawn them.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { inkFor, type MapLook } from '../../shared/mapInk'
import { MARKER_KINDS, PACK_STYLES, noCounts, isMarkerKind, type PackCounts, type PackMade } from '../../shared/mapMarkers'
import { levelsWithOwn, parseLevels } from '../../shared/packLevels'

/** The name in the game's map list. A hyphen, not a space: a pack folder with hyphens is known to load in EQ Legends. */
export const PACK_FOLDER = 'Community-Edition'

/** One folder a look, so both can be in the game's list: a character on the dark map window and one on the light share the maps folder. */
export const PACK_FOLDERS: Readonly<Record<MapLook, string>> = { light: PACK_FOLDER, dark: `${PACK_FOLDER}-Dark` }

/** The app's file in it. Not a .txt, so neither the game nor a map reader takes it for a zone. */
export const PACK_MARK_FILE = 'community-edition-pack.json'

const MADE_BY = 'eq-legends-companion-map-pack'

export const errCode = (err: unknown): string => (err as NodeJS.ErrnoException | null)?.code ?? ''

/** What Windows answers for a file another program holds; a folder the app may not write in answers the same, but for good. */
export const isLocked = (err: unknown): boolean => ['EPERM', 'EACCES', 'EBUSY'].includes(errCode(err))

/** Do it, and again a few times when another program (a virus scan, a backup) holds the file for a moment. */
export async function patiently<T>(act: () => Promise<T>): Promise<T> {
  for (const wait of [50, 150, 300, 500]) {
    try {
      return await act()
    } catch (err) {
      if (!isLocked(err)) throw err
      await new Promise((r) => setTimeout(r, wait))
    }
  }
  return act()
}

/** Is anything of that name there, a link included? Not being able to tell counts as yes. */
export async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path)
    return true
  } catch (err) {
    return errCode(err) !== 'ENOENT'
  }
}

/** What the mark file holds. */
export interface PackMark {
  madeBy: typeof MADE_BY
  version: 1
  /** every file the app wrote here, with the sha256 of what it wrote (two while a write is under way: new, old) */
  files: Record<string, string[]>
  /** the last finished run; null while one is under way or was cut short; absent from the first packs */
  made?: PackMade | null
}

export const newMark = (files: PackMark['files'] = {}): PackMark => ({ madeBy: MADE_BY, version: 1, files, made: null })

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

/** The run as the file states it, each field only when it is what it should be; null for no run at all. */
function parseMade(raw: unknown): PackMade | null {
  const m = (raw ?? {}) as Partial<PackMade>
  if (!isCount(m.at) || !Array.isArray(m.kinds)) return null
  const counts = m.counts as Partial<PackCounts> | undefined
  const kept = Array.isArray(m.kept) ? m.kept.filter((f) => typeof f === 'string') : []
  const levels = parseLevels(m.levels)
  return {
    at: m.at,
    kinds: m.kinds.filter(isMarkerKind),
    ...(levelsWithOwn(levels).length > 0 ? { levels } : {}),
    symbols: m.symbols === true,
    ...(typeof m.key === 'string' ? { key: m.key } : {}),
    ...(typeof m.base === 'string' ? { base: m.base } : {}),
    ...(isCount(m.zones) ? { zones: m.zones } : {}),
    ...(isCount(m.bytes) ? { bytes: m.bytes } : {}),
    ...(kept.length > 0 ? { kept } : {}),
    // a kind the app did not have yet when the pack was made: none
    ...(typeof counts === 'object' && MARKER_KINDS.every((k) => isCount(counts[k] ?? 0)) ? { counts: { ...noCounts(), ...counts } } : {})
  }
}

/** The mark file's text as a mark, or null when it is not one of ours. */
export function parseMark(text: string): PackMark | null {
  try {
    const raw = JSON.parse(text) as Partial<PackMark> | null
    if (raw?.madeBy !== MADE_BY || raw.version !== 1 || typeof raw.files !== 'object') return null
    const files: PackMark['files'] = {}
    for (const [name, hashes] of Object.entries(raw.files)) {
      if (Array.isArray(hashes)) files[name] = hashes.filter((h) => typeof h === 'string')
    }
    return { madeBy: MADE_BY, version: 1, files, ...(raw.made === undefined ? {} : { made: parseMade(raw.made) }) }
  } catch {
    return null
  }
}

// ---- is a folder one the app must not read back? ------------------------------------------------------

/** The app's inks in one look by layer file: colour and size of every kind it adds, as a label record has them. */
const inksOf = (look: MapLook): Record<number, ReadonlySet<string>> =>
  Object.fromEntries(
    ([1, 2, 3] as const).map((layer) => [layer, new Set(MARKER_KINDS.filter((k) => k !== 'zoneline' && PACK_STYLES[k].layer === layer).map((k) => [...inkFor(PACK_STYLES[k].rgb, look), PACK_STYLES[k].size].join()))])
  )
const INKS: Readonly<Record<MapLook, Record<number, ReadonlySet<string>>>> = { light: inksOf('light'), dark: inksOf('dark') }

const LABEL_INK = /^P [^,\r\n]*,[^,\r\n]*,[^,\r\n]*,\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),/gm

/** Does a layer file of the folder hold a label in one of the app's own inks, on that ink's own layer? No label of the game's maps or of
 *  another author's set of 34,000 does (2026-12-27). */
function holdsOurMarks(dir: string, look: MapLook): boolean {
  for (const file of readdirSync(dir)) {
    const layer = /_([123])\.txt$/i.exec(file)?.[1]
    if (layer === undefined) continue
    for (const m of readFileSync(join(dir, file), 'latin1').matchAll(LABEL_INK)) if (INKS[look][Number(layer)].has(m.slice(1, 5).join())) return true
  }
  return false
}

/**
 * Does `<root>/<name>` hold the marks this app writes? Then no map reader takes it for a map set, or every mark would stand on the Zone
 * map twice. Asked by what is there, not by whether the mark file reads: it may be damaged, gone, or held by a scan or a run.
 *
 * - A folder with a file of the mark's name is ours, whatever it is called now and whatever the file says: a copy holds the same marks.
 * - Without one, a folder of the pack's name is ours when its labels are. A set a player made under that name is a map set like any
 *   other, unless they took some of our labels into it. The dark set's folder likewise, by its own colours.
 *
 * Only for READING. The writer asks for a mark it can read (communityPack.ts `openFolder`) before it touches anything.
 */
export function isOwnPack(root: string, name: string): boolean {
  const dir = join(root, name)
  if (existsSync(join(dir, PACK_MARK_FILE))) return true
  const look = (['light', 'dark'] as const).find((l) => PACK_FOLDERS[l].toLowerCase() === name.toLowerCase())
  if (look === undefined) return false
  try {
    return holdsOurMarks(dir, look)
  } catch {
    // A file of it cannot be read now: not drawing the folder this once beats drawing every mark twice.
    return true
  }
}

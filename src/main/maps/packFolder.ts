// The in-game map pack's own folder: its name, and how the app knows a folder of that name is its own. Apart from the
// writer (communityPack.ts) because pack discovery (packs.ts) asks too: the Maps tab draws these marks itself, so it never
// reads the pack back as if another author had drawn them.

import { readFileSync } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { MARKER_KINDS, noCounts, isMarkerKind, type PackCounts, type PackMade } from '../../shared/mapMarkers'

/** The name in the game's map list. A hyphen, not a space: a pack folder with hyphens is known to load in EQ Legends. */
export const PACK_FOLDER = 'Community-Edition'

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
  return {
    at: m.at,
    kinds: m.kinds.filter(isMarkerKind),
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

/** Is `<root>/<name>` the pack this app wrote? */
export function isOwnPack(root: string, name: string): boolean {
  if (name.toLowerCase() !== PACK_FOLDER.toLowerCase()) return false
  try {
    return parseMark(readFileSync(join(root, name, PACK_MARK_FILE), 'utf8')) !== null
  } catch {
    return false
  }
}

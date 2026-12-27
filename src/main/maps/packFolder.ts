// The in-game map pack's own folder: its name, and how the app knows a folder of that name is its own. Apart from the
// writer (communityPack.ts) because pack discovery (packs.ts) asks too: the Maps tab draws these marks itself, so it never
// reads the pack back as if another author had drawn them.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The name in the game's map list. A hyphen, not a space: a pack folder with hyphens is known to load in EQ Legends. */
export const PACK_FOLDER = 'Community-Edition'

/** The app's file in it. Not a .txt, so neither the game nor a map reader takes it for a zone. */
export const PACK_MARK_FILE = 'community-edition-pack.json'

const MADE_BY = 'eq-legends-companion-map-pack'

/** What the mark file holds. */
export interface PackMark {
  madeBy: typeof MADE_BY
  version: 1
  /** every file the app wrote here, with the sha256 of what it wrote (two while a write is under way: new, old) */
  files: Record<string, string[]>
}

export const newMark = (files: PackMark['files'] = {}): PackMark => ({ madeBy: MADE_BY, version: 1, files })

/** The mark file's text as a mark, or null when it is not one of ours. */
export function parseMark(text: string): PackMark | null {
  try {
    const raw = JSON.parse(text) as Partial<PackMark> | null
    if (raw?.madeBy !== MADE_BY || raw.version !== 1 || typeof raw.files !== 'object') return null
    const files: PackMark['files'] = {}
    for (const [name, hashes] of Object.entries(raw.files)) {
      if (Array.isArray(hashes)) files[name] = hashes.filter((h) => typeof h === 'string')
    }
    return newMark(files)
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

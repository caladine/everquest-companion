// wikiTitles.ts — the page titles the wiki had when this build's data was made (data/wikiTitles.json,
// scripts/gen-wiki-titles.mts), for a Copy click with no wiki key (owner, 2026-12-23). A corpus file
// read on the first ask, never at launch (data/corpusFiles.ts), and never a request.
//
// "Listed" is a page that existed then. "Not listed" is no page AS OF `wikiTitlesBuiltAt()`, never a live
// answer: nothing here is written to the knowledge caches. The list may hold one of two titles that
// differ only in capitals (scripts/sources/wikiTitles.ts), so a loose match proves a page, not its spelling.

import { readCorpus } from './data/corpusFiles'
import { titleKey } from '../shared/gapExistingPage'

interface WikiTitlesFile {
  packBuiltAt: string
  titles: string[]
}
const file = (): WikiTitlesFile => readCorpus('wikiTitles') as WikiTitlesFile

/** A title with its capitals and its apostrophes folded: the game prints a backtick where some pages have `'`. */
const looseKey = (t: string): string => titleKey(t).toLowerCase().replace(/[`’‘]/g, "'")

let index: { exact: ReadonlySet<string>; loose: ReadonlyMap<string, string> } | null = null
function titles(): NonNullable<typeof index> {
  if (index !== null) return index
  const loose = new Map<string, string>()
  for (const t of file().titles) if (!loose.has(looseKey(t))) loose.set(looseKey(t), t)
  index = { exact: new Set(file().titles), loose }
  return index
}

/** When the wiki had these titles. */
export const wikiTitlesBuiltAt = (): string => file().packBuiltAt

/** The page's title as listed: the same title by MediaWiki's rules, else one in other capitals or apostrophes. */
export function listedTitle(name: string): string | undefined {
  const { exact, loose } = titles()
  const key = titleKey(name)
  return exact.has(key) ? key : loose.get(looseKey(name))
}

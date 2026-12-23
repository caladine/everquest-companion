// wikiTitles.ts — the page titles eqlwiki had when our data was built, gathered from what is already on
// this PC (owner, 2026-12-23, requirements/wiki-traffic.md: "work around the rest with cache"). Pure:
// scripts/gen-wiki-titles.mts does the I/O, src/main/wikiTitles.ts reads the file.
//
// The wiki's data pack lists the most titles, but not every one: where two titles differ only in
// capitals it keeps one of them (measured 2026-12-23: 918 of our mob pages and `Unfortunate News` are
// not in its list, while another capitalization is). So the titles our own data states are joined in.

import { titleKey } from '../../src/shared/gapExistingPage'

/** A pack list's entry: a title, or a name with the title it has (one row of 27,276, 2026-12-22). */
export type PackTitle = string | { name?: string; wikiTitle?: string }

/** What MediaWiki takes in no title: a row holding one is page text the pack misread (`Bat Meat|statsblock=`). */
const NO_TITLE = /[[\]{}|#<>\n]/

const textOf = (t: PackTitle): string => (typeof t === 'string' ? t : (t.wikiTitle ?? t.name ?? ''))

/** Every title once, as MediaWiki writes it (spaces, first letter a capital), in code-unit order. */
export function gatherTitles(lists: Iterable<readonly PackTitle[]>): string[] {
  const out = new Set<string>()
  for (const list of lists) {
    for (const t of list) {
      const title = titleKey(textOf(t))
      if (title !== '' && !NO_TITLE.test(title)) out.add(title)
    }
  }
  return [...out].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** The file's head: where the titles come from and when. */
export interface TitlesHead {
  source: string
  packVersion: string
  packBuiltAt: string
}

/** The file's text, one title a line, so a day's new pages are a few added lines in the diff. */
export function titlesJson(head: TitlesHead, titles: readonly string[]): string {
  const top = Object.entries({ ...head, count: titles.length }).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
  return `{\n${top.join(',\n')},\n  "titles": [\n${titles.map((t) => JSON.stringify(t)).join(',\n')}\n  ]\n}\n`
}

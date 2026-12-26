// shared/gapQuestLacks.ts — Copy on a Quests row when the wiki was not asked, for want of a usable key
// (owner, 2026-12-23, requirements/wiki-traffic.md). The page's text as it stood when the app was built is
// in the app (the Quests tab's Wiki guide, quests/questGuide.ts) and so are its top-table facts
// (quests.json). The log is compared against those with the live copy's own rules (gapQuestMerge.ts), and
// only the lines the page lacks come out: never the page, since pasting old text erases newer edits.
//
//   * lacks: the page is listed and its text is in the app: the lines to add, each group under a comment;
//   * logOnly: the page is listed and the app has no whole text of it: the log's own draft, to take lines from;
//   * unlisted: no page was listed: the whole new page, to make once the wiki has been checked.
//
// The guide's first pass takes out the top table, the categories and the templates, so nothing is said of a
// category, and the table is compared with the catalog instead.

import { handChange, mergeQuestPage, plainWords, plainWordsKeep, type QuestCopyRow } from './gapQuestMerge'
import { npcOf, questDraftPage, questPageGaps, topRow, zoneOf, type QuestPageContext } from './gapQuestPage'
import { questLogOf, questPageTitle, relatedNpcs, relatedZones, type QuestCatalogEntry, type QuestLog } from './gapQuests'

export interface QuestShippedCopy {
  kind: 'lacks' | 'logOnly' | 'unlisted'
  title: string
  text: string
  /** The additions, in words. */
  changes: string[]
  /** What the log says otherwise than the page did. */
  notes: string[]
}

/** The page as the app holds it: its title when listed, its text when kept, its catalog entry. */
export interface QuestShippedPage {
  page?: string
  guide?: string
  entry?: QuestCatalogEntry
}

const CATEGORY = /^\s*\[\[\s*category\s*:/i
/** A part drawn from another page (`''See [[X]]: Y''`, wikiTextTemplates.ts): the app does not hold those words. */
const ELSEWHERE = "''See [["

/** The names the log met that neither the page's cell nor its other cells hold. */
function unnamed(met: readonly string[], cells: readonly (string | undefined)[], shown: (n: string) => string): string[] {
  const has = new Set(cells.map((c) => plainWords(c ?? '')))
  return met.filter((n) => !has.has(plainWords(n)) && !has.has(plainWords(shown(n))))
}

/** The values the player typed that the page does not state, with what it does. */
function handAdds(entry: QuestCatalogEntry, fields: Readonly<Record<string, string>>): { label: string; value: string; said: string }[] {
  const cells: Partial<Record<string, string>> = { 'Starts In': entry.startZone, 'Quest Giver': entry.giver, 'Minimum Level': entry.minLevel === undefined ? undefined : String(entry.minLevel) }
  return Object.entries(fields).flatMap(([label, value]) => {
    const said = cells[label] ?? ''
    return plainWordsKeep(said) === plainWordsKeep(value) ? [] : [{ label, value, said }]
  })
}

/** The top table's lines: a row the page lacks whole or the player typed, and the names to add to a list it has. */
function tableAdds(entry: QuestCatalogEntry, log: QuestLog, c: QuestPageContext, fields: Readonly<Record<string, string>>): { lines: string[]; changes: string[] } {
  const hand = handAdds(entry, fields)
  const own = questPageGaps(entry, log, c).filter(([label]) => label !== 'Related NPCs' && !hand.some((h) => h.label === label))
  const rows = [...own, ...hand.map((h) => [h.label, h.value] as const)]
  const zones = unnamed(relatedZones(log), [entry.startZone, ...(entry.relatedZones ?? [])], (z) => zoneOf(z, c)).map((z) => zoneOf(z, c))
  const npcs = unnamed(relatedNpcs(log), [entry.giver, ...(entry.relatedNpcs ?? [])], (n) => npcOf(n, c)).map((n) => npcOf(n, c))
  const lists = ([['Related Zones', zones], ['Related NPCs', npcs]] as const).filter(([, names]) => names.length > 0)
  return {
    lines: [
      ...(rows.length === 0 ? [] : ['<!-- Top table: fill these rows -->', rows.map(([label, value]) => topRow(label, value)).join('\n|-\n'), '']),
      ...lists.flatMap(([label, names]) => [`<!-- ${label}: add to the row -->`, names.join(', '), ''])
    ],
    changes: [...own.map(([label, value]) => `${label}: ${plainWordsKeep(value)}`), ...hand.map((h) => handChange(h.label, h.value, h.said)), ...lists.map(([label, names]) => `${label}: + ${plainWordsKeep(names.join(', '))}`)]
  }
}

/** The lines the live merge would add to the page's body, each run apart. */
function bodyAdds(guide: string, name: string, log: QuestLog, c: QuestPageContext): { lines: string[]; changes: string[]; notes: string[] } {
  const merged = mergeQuestPage(guide, name, log, c)
  const lines: string[] = []
  merged.text.split('\n').forEach((line, i) => {
    if (!merged.added[i] || CATEGORY.test(line)) return
    if (line.trim() !== '' || (lines.at(-1) ?? '').trim() !== '') lines.push(line)
  })
  return { lines: lines.length === 0 ? [] : ['<!-- Page text: add these lines where they belong -->', ...lines], changes: merged.changes.filter((x) => !x.startsWith('Category:')), notes: merged.notes }
}

/** A quest row's Copy from the app's own data. */
export function questShippedCopy(row: QuestCopyRow, on: QuestShippedPage, c: QuestPageContext = {}): QuestShippedCopy {
  const name = questPageTitle(row.name)
  const log = questLogOf(row) ?? { npcs: [], steps: [], reruns: 0 }
  const title = on.entry?.page ?? on.page
  if (title === undefined) return { kind: 'unlisted', title: name, text: questDraftPage(name, log, c), changes: [], notes: [] }
  if (on.entry === undefined || on.guide === undefined || on.guide.trim() === '' || on.guide.includes(ELSEWHERE)) {
    return { kind: 'logOnly', title, text: questDraftPage(name, log, c), changes: [], notes: [] }
  }
  const table = tableAdds(on.entry, log, c, row.edit?.fields ?? {})
  const body = bodyAdds(on.guide, name, log, c)
  const text = [...table.lines, ...body.lines].join('\n').trim()
  return { kind: 'lacks', title, text: text === '' ? '' : `${text}\n`, changes: [...table.changes, ...body.changes], notes: body.notes }
}

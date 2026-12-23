// shared/gapShipped.ts — Copy on the Gaps tab when the wiki was not asked, for want of a usable key (owner,
// 2026-12-23, requirements/wiki-traffic.md: "work around the rest with cache"). The app's own data says
// whether the page exists and what it held when the data was built. ONLY WHAT IT LACKS is given, never
// a whole page: a page rebuilt from old text and pasted would erase newer edits. A field the data does
// not record is said to be unknown, never guessed: a value MISSING FROM THE RECORD is one of those, since the
// scraper leaves out what it cannot read (a location in words, on 629 pages; review, 2026-12-23). Pure, so the rule is tested apart from the app.

import { draftDropsLines, foldedTitle, newBlocks, type DropsLine } from './gapDropsFromMerge'
import { levelOffer } from './gapLevels'
import type { LevelSay } from './gapLevels'
import { fieldSection, isUnfilled, templateFieldSpans } from './gapPageMerge'
import type { MobEntry } from './mobTypes'
import type { WikiReadMiss } from './wikiKey'

/** Why the wiki was not asked: no key saved, or the saved one refused. */
export type KeyMiss = Exclude<WikiReadMiss, 'offline'>
/** Each reason in the player's words, with its button; the third, the wiki out of reach, keeps the dialogs' own line. */
export const KEY_MISS_WORDS: Record<KeyMiss, { line: string; button: string }> = {
  noKey: { line: 'Add your wiki key to copy the whole page, read live. The wiki gives keys out free.', button: 'Add wiki key' },
  keyRejected: { line: 'The wiki refused your key. Replace it to copy the whole page, read live.', button: 'Replace wiki key' }
}
export type ShippedKind = 'item' | 'mob' | 'quest'

/** What the app's own data knows of one page (main/gapShippedPage.ts). */
export interface ShippedPage {
  /** when the wiki had the titles listed */
  titlesAt: string
  /** when the page facts were read off the wiki */
  dataAt: string
  /** the page's title; absent when no page was listed */
  page?: string
  /** a mob page's record; absent when the data holds none */
  mob?: MobEntry
  /** the names an item page has under `|dropsfrom`; absent when the data holds no record of the page */
  dropsFrom?: string[]
}

/** A piece to paste: a whole field, or lines to add to a list the page has. */
export interface ShippedPiece {
  field: string
  value: string
  /** lines for a list the page already has */
  add?: true
}

export interface ShippedMobCopy {
  /** lines the page's own list did not name, and one-line fields it held only a `?` for */
  lacks: ShippedPiece[]
  /** fields the page fills otherwise, with what it said */
  stated: (ShippedPiece & { page: string })[]
  /** fields the app's data does not record, or holds no value for: the page may have them */
  unknown: ShippedPiece[]
}

/** The page's lists, by the template field; undefined when the data shows none. */
const LISTS: Readonly<Record<string, (m: MobEntry) => readonly string[] | undefined>> = {
  known_loot: (m) => (m.drops === undefined && m.commonDrops === undefined ? undefined : [...(m.drops ?? []), ...(m.commonDrops ?? [])]),
  common_loot: (m) => (m.drops === undefined && m.commonDrops === undefined ? undefined : [...(m.drops ?? []), ...(m.commonDrops ?? [])]),
  factions: (m) => m.factions,
  opposing_factions: (m) => m.factions,
  related_quests: (m) => m.relatedQuests
}

/** The page's single values, as the data keeps them; '' when it shows none. */
const VALUES: Readonly<Record<string, (m: MobEntry) => string>> = {
  imagefilename: (m) => m.image ?? '',
  name: (m) => m.name,
  class: (m) => m.class ?? '',
  level: (m) => m.level ?? '',
  zone: (m) => (m.zones ?? []).join(', '),
  location: (m) => (m.loc ?? []).map((p) => `(${String(p.ns)}, ${String(p.ew)})`).join(', ')
}

const loose = (s: string): string => foldedTitle(s).replace(/[`’‘]/g, "'")
/** What a list line is about: its first link or item box. */
const subjectOf = (line: string): string | undefined => {
  const m = /\[\[([^\]|#]+)|\{\{:([^}|]+)/.exec(line)
  return m === null ? undefined : (m[1] ?? m[2])
}
/** A value without its markup, to tell `[[Lake Rathe]]` from another zone. */
const bare = (s: string): string => loose(s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1'))

/** The draft's lines about something the page's list did not name. */
function newLines(value: string, has: readonly string[]): string[] {
  const known = new Set(has.map(loose))
  return value.split('\n').filter((l) => {
    const subject = subjectOf(l)
    return subject !== undefined && !known.has(loose(subject))
  })
}

function placeList(out: ShippedMobCopy, piece: ShippedPiece, has: readonly string[] | undefined): void {
  if (has === undefined) {
    out.unknown.push(piece)
    return
  }
  const lines = newLines(piece.value, has)
  if (lines.length > 0) out.lacks.push({ field: piece.field, value: lines.join('\n'), add: true })
}

/** A field the page states otherwise; a level it already covers is nothing to say, one it does not is offered as the page would hold it. */
function placeStated(out: ShippedMobCopy, piece: ShippedPiece, page: string, level: { offer?: string } | undefined): void {
  if (level !== undefined && level.offer === undefined) return
  out.stated.push({ ...piece, value: level?.offer ?? piece.value, page })
}

/** The draft's fields against the page's record: the list lines it did not name, what it states otherwise, and what the data cannot say. */
export function shippedMobCopy(mob: MobEntry | undefined, draft: string, say?: LevelSay): ShippedMobCopy {
  const out: ShippedMobCopy = { lacks: [], stated: [], unknown: [] }
  for (const s of templateFieldSpans(draft)) {
    const piece = { field: s.field, value: draft.slice(s.start, s.end).trim() }
    if (piece.value === '') continue
    const key = s.field.toLowerCase()
    const list = LISTS[key]
    const one = VALUES[key]
    if (mob === undefined || (list === undefined && one === undefined)) out.unknown.push(piece)
    else if (list !== undefined) placeList(out, piece, list(mob))
    else {
      const page = one(mob)
      if (page === '') out.unknown.push(piece)
      else if (isUnfilled(page)) out.lacks.push(piece) // a `?`: the page was read, and nobody had filled it
      else if (bare(page) !== bare(piece.value)) placeStated(out, piece, page, key === 'level' ? levelOffer(page, piece.value, say) : undefined)
    }
  }
  return out
}

/** A piece as pasted: the field, or its lines under a comment naming the list they go in. */
export const pieceText = (p: ShippedPiece): string => (p.add === true ? `<!-- ${p.field}: add these lines -->\n${p.value}` : fieldSection(p.field, p.value))

/** The `|dropsfrom` lines the page did not name; `known` false when the data holds no record of the page. */
export function shippedDropsCopy(has: readonly string[] | undefined, draft: string): { text: string; added: number; known: boolean } {
  const lines = draftDropsLines(draft)
  if (has === undefined || has.length === 0) return { text: draft, added: lines.length, known: has !== undefined }
  const names = new Set(has.map(loose))
  const fresh = lines.filter((l) => !names.has(loose(l.subject)))
  const byZone = new Map<string, DropsLine[]>()
  for (const l of fresh) byZone.set(l.zone, [...(byZone.get(l.zone) ?? []), l])
  return { text: fresh.length === 0 ? '' : `${newBlocks(byZone)}\n`, added: fresh.length, known: true }
}

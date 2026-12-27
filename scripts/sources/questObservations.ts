// scripts/sources/questObservations.ts — THE OWNER'S OBSERVATIONS STORE (owner, 2026-12-08: "this needs to not get erased
// by updates to the wiki unless someone puts it on the wiki"). One file per quest page,
// scripts/sources/quest-observations/<pageId>.json: what he saw in his own log that the wiki does not say (a measured time,
// an EQL difference: "On EQL, answer 'no' to 'are you an illusion?'"), each keyed to its step by NPC, kind and item (never
// a line index or the wiki revision, so a page edit leaves it alone), with its source and a `retireWhen`: text (or
// `/regex/flags`) that, once the wiki page holds it, means the wiki says it now. build-quest-pack.mts packs every entry
// not retired into the quest's detail (`observed`, shown on the step: shared/quests/questPageWarns.ts `questAddObserved`) and prints the
// retired ones and those whose step key matches nothing on the page; neither is ever deleted from the store here (a
// person removes a retired entry by hand). A player's report belongs here too, never only in an override's words: the
// Shaman Epic's Ancient Journal was, and the page rewrite of 2026-12-24 took it (put back 2026-12-27). The review's AI
// overrides (quest-review/) are keyed to the wiki revision and go stale on an edit; these do not.
// A step the page never had, or lost, is a file's `talks`: an optional talk put before the step it names, in that step's part
// (the Magician Epic's "Talk to Vira", 2026-12-05). It is packed as any step, so nothing that draws a quest knows of it.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stepIdsOf } from '../../src/shared/quests/questStepId'
import { questTalkNpcKey } from '../../src/shared/quests/questTalk'
import { questWikitext } from './questPackInputs'
import type { QuestDetail, QuestObservation, QuestStep, QuestStepKey } from '../../src/shared/quests/types'

export const OBSERVATIONS_DIR = 'scripts/sources/quest-observations'

/** What the store reads of a detail (the slim form or the full). */
type PageDetail = Pick<QuestDetail, 'pageId' | 'sayLines' | 'observed'> & { steps?: readonly Partial<Pick<QuestStep, 'npc' | 'needs' | 'gives'>>[] }

export interface QuestObservationEntry extends QuestObservation {
  /** text, or `/regex/flags`, that once on the wiki page retires the entry */
  retireWhen: string
}

/** A talk a player told us of that the page does not have. Always one the quest can do without (`story`, shown with the
 *  optional steps): only the page can ask for a step. */
export interface QuestObservedTalk {
  /** the step it comes before: its NPC, and an item it takes or gives */
  before: Required<Pick<QuestStepKey, 'npc' | 'item'>>
  add: { npc: string; text: string; zone?: string }
  source: string
  retireWhen: string
}

export interface QuestObservationFile {
  pageId: number
  /** the page's title when written (the page id is the key: a rename keeps it) */
  page: string
  observations: QuestObservationEntry[]
  talks?: QuestObservedTalk[]
}

const isEntry = (v: unknown): v is QuestObservationEntry => {
  const o = v as Partial<QuestObservationEntry> | null
  return typeof o === 'object' && o !== null && (typeof o.step?.npc === 'string' || typeof o.step?.item === 'string') && typeof o.source === 'string' && typeof o.retireWhen === 'string'
}

const isTalk = (v: unknown): v is QuestObservedTalk => {
  const o = v as Partial<QuestObservedTalk> | null
  return typeof o === 'object' && o !== null && typeof o.before?.npc === 'string' && typeof o.before.item === 'string' && typeof o.add?.npc === 'string' && typeof o.add.text === 'string' && typeof o.source === 'string' && typeof o.retireWhen === 'string'
}

/** A step key in the report's words. */
const stepName = (e: QuestObservationEntry): string => e.step.npc ?? e.step.item ?? ''

/** The store's files, each checked; a malformed one is reported and left out, never rewritten. */
export function readQuestObservations(root: string): QuestObservationFile[] {
  const dir = join(root, OBSERVATIONS_DIR)
  if (!existsSync(dir)) return []
  const out: QuestObservationFile[] = []
  for (const name of readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)).sort()) {
    const v = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Partial<QuestObservationFile>
    if (typeof v.pageId === 'number' && Array.isArray(v.observations) && v.observations.every(isEntry) && (v.talks ?? []).every(isTalk)) out.push(v as QuestObservationFile)
    else console.error(`quest-observations: ${name} is not an observations file, left out`)
  }
  return out
}

/** Whether the wiki page now holds an entry's `retireWhen`. */
export function questObservationRetired(e: Pick<QuestObservationEntry, 'retireWhen'>, wikitext: string): boolean {
  const re = /^\/(.+)\/([a-z]*)$/.exec(e.retireWhen)
  return re === null ? wikitext.toLowerCase().includes(e.retireWhen.toLowerCase()) : new RegExp(re[1], re[2]).test(wikitext)
}

/** Whether a step key names an NPC the page has: a step's, or one its say lines speak to or greet; without an NPC, an item a
 *  step takes. */
function keyMatches(e: QuestObservationEntry, d: PageDetail): boolean {
  if (e.step.npc === undefined) return (d.steps ?? []).some((s) => [...(s.needs ?? []), ...(s.gives ?? [])].some((g) => g.item.toLowerCase() === e.step.item?.toLowerCase()))
  const key = questTalkNpcKey(e.step.npc)
  const said = (d.sayLines ?? []).flatMap((l) => [l.npc, /^hail,?\s+(.+?)[.!]?$/i.exec(l.say.trim())?.[1], l.greet])
  return [...(d.steps ?? []).map((s) => s.npc), ...said].some((n) => n !== undefined && questTalkNpcKey(n) === key)
}

export interface QuestObservationReport {
  /** `<page>: <note>` for each entry the wiki now says (left out of the pack, kept in the store) */
  retired: string[]
  /** `<page>: <npc>` for each entry whose step key matches nothing on the page, or whose page has no detail (packed anyway) */
  unmatched: string[]
}

/** The page's steps with a file's talks in their places; a retired talk, or one whose step is gone, is reported and left out. */
function withTalks(f: QuestObservationFile, d: { page: string; steps: readonly QuestStep[]; text: string }, report: QuestObservationReport): QuestStep[] {
  const { page, text } = d
  const out = [...d.steps]
  const same = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase()
  for (const t of f.talks ?? []) {
    if (questObservationRetired(t, text)) {
      report.retired.push(`${page}: ${t.add.text} (the wiki now says "${t.retireWhen}")`)
      continue
    }
    const at = out.findIndex((s) => same(s.npc, t.before.npc) && [...(s.gives ?? []).map((g) => g.item), ...(s.receives ?? [])].some((x) => same(x, t.before.item)))
    if (at < 0) {
      report.unmatched.push(`${page}: ${t.add.text}`)
      continue
    }
    const { part } = out[at]
    out.splice(at, 0, { id: stepIdsOf([{ part, text: t.add.text }])[0], order: at, kind: 'talk', optional: true, story: true, ...(part === undefined ? {} : { part }), ...t.add })
  }
  return out.map((s, order) => ({ ...s, order }))
}

/** `withTalks` over a built pack's details. */
export function packQuestTalks(details: Record<string, QuestDetail>, files: readonly QuestObservationFile[], wikitextOf: (pageId: number) => string | undefined): QuestObservationReport {
  const report: QuestObservationReport = { retired: [], unmatched: [] }
  for (const f of files.filter((x) => (x.talks ?? []).length > 0)) {
    const [page, d] = Object.entries(details).find(([, x]) => x.pageId === f.pageId) ?? []
    if (page === undefined || d?.steps === undefined) report.unmatched.push(`${f.page} (page ${String(f.pageId)}, no detail)`)
    else details[page] = { ...d, steps: withTalks(f, { page, steps: d.steps, text: wikitextOf(f.pageId) ?? '' }, report) }
  }
  return report
}

/**
 * The store into the details: every entry not retired is the detail's `observed` (whatever the page's revision), the
 * retired ones and the unmatched ones reported. `wikitextOf` is the cached page text by page id.
 */
export function applyQuestObservations<D extends PageDetail>(files: readonly QuestObservationFile[], details: Record<string, D>, wikitextOf: (pageId: number) => string | undefined): QuestObservationReport {
  const report: QuestObservationReport = { retired: [], unmatched: [] }
  const byId = new Map(Object.entries(details).flatMap(([page, d]) => (d.pageId === undefined ? [] : [[d.pageId, page] as const])))
  for (const f of files) {
    const page = byId.get(f.pageId)
    if (page === undefined) {
      report.unmatched.push(...f.observations.map((e) => `${f.page} (page ${String(f.pageId)}, no detail): ${stepName(e)}`))
      continue
    }
    const text = wikitextOf(f.pageId) ?? ''
    const kept: QuestObservation[] = []
    for (const e of f.observations) {
      if (questObservationRetired(e, text)) {
        report.retired.push(`${page}: ${e.note ?? `${String(e.minutes ?? '')} min`} (the wiki now says "${e.retireWhen}")`)
        continue
      }
      if (!keyMatches(e, details[page])) report.unmatched.push(`${page}: ${stepName(e)}`)
      const { retireWhen: _r, ...shown } = e
      kept.push(shown)
    }
    if (kept.length > 0) details[page] = { ...details[page], observed: kept }
  }
  return report
}

/** The store into a built pack's details (build-quest-pack.mts, and the pack's own test): the report to print. */
export function packQuestObservations(details: Record<string, QuestDetail>, root: string): QuestObservationReport {
  const files = readQuestObservations(root)
  const textOf = (id: number): string | undefined => questWikitext(root, id) ?? undefined
  const talks = packQuestTalks(details, files, textOf)
  const notes = applyQuestObservations(files, details, textOf)
  return { retired: [...talks.retired, ...notes.retired], unmatched: [...talks.unmatched, ...notes.unmatched] }
}

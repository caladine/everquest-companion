// cleanup/questFacts.ts — A QUEST AS THE CLEANUP JUDGE READS IT (fork #59), off the Quests tab's data and the Plane of
// Sky tests. Done is the caller's word for the quest's page or Sky test. Pure.

import type { ClassAbbr } from '../classCombo'
import { isEpicQuest, questClassSet } from '../quests/questBrowse'
import type { QuestDetailIndex } from '../quests/types'
import type { ItemRowFacts } from '../itemUse'
import type { QuestEntry } from '../types'
import { questKey } from '../poskyKey'
import type { CleanupQuest } from './types'

export interface SkyTest {
  className: string
  name: string
  reward?: string
}

export interface QuestFactsInput {
  quests: readonly QuestEntry[]
  details: QuestDetailIndex
  sky: readonly SkyTest[]
  /** every step of the quest's page is done */
  done: (page: string) => boolean
  /** the Sky test was turned in at least once (`questKey`) */
  skyDone: (key: string) => boolean
}

const ALL_CLASSES = 16
/** A page of several quests, or one of a numbered line of them (`First Test of Kejaar`): one done says nothing of the rest. */
const SET = /quests(?: |$)|\b(?:first|second|third|fourth|fifth|sixth|final)\b/i

function classesOf(words: readonly string[] | undefined): CleanupQuest['classes'] {
  if (words?.some((w) => /^(?:all|any)\b/i.test(w.trim())) === true) return 'all'
  const set: Set<ClassAbbr> | null = questClassSet(words)
  if (set === null) return null
  return set.size >= ALL_CLASSES ? 'all' : set
}

function ofEntry(q: QuestEntry, x: QuestFactsInput): CleanupQuest {
  return {
    name: q.name,
    classes: classesOf(q.classes),
    rewards: (q.rewards ?? []).map((r) => r.name),
    repeat: q.repeatable === true || q.repeatMixed === true || q.repeatStep !== undefined,
    set: SET.test(q.name),
    epic: isEpicQuest(q, x.details[q.page]) || /\bepic\b/i.test(q.name),
    done: x.done(q.page)
  }
}

/** A Sky test can be done again for a copy to merge (requirements: Plane of Sky), so done never ends it. */
function ofSky(q: SkyTest, x: QuestFactsInput): CleanupQuest {
  return { name: q.name, classes: classesOf([q.className]), rewards: q.reward === undefined ? [] : [q.reward], repeat: true, set: false, epic: false, done: x.skyDone(questKey(q)) }
}

/** The quests by name or page title, each read once. */
export function questFacts(x: QuestFactsInput): (name: string) => CleanupQuest | undefined {
  const sky = new Map(x.sky.map((q) => [q.name.toLowerCase(), q]))
  const by = new Map<string, QuestEntry>()
  for (const q of x.quests) by.set(q.page.toLowerCase(), q)
  for (const q of x.quests) by.set(q.name.toLowerCase(), q)
  const read = new Map<string, CleanupQuest | undefined>()
  return (name) => {
    const key = name.toLowerCase()
    if (read.has(key)) return read.get(key)
    const s = sky.get(key)
    const q = by.get(key)
    const facts = s !== undefined ? ofSky(s, x) : q === undefined ? undefined : ofEntry(q, x)
    read.set(key, facts)
    return facts
  }
}

/** What the quests these items are for give: the judge asks what each of those is good for in turn. */
export function rewardNames(items: readonly string[], facts: ReadonlyMap<string, ItemRowFacts>, quest: (name: string) => CleanupQuest | undefined): string[] {
  const out = new Set<string>()
  for (const i of items) {
    const f = facts.get(i)
    for (const q of f === undefined ? [] : [...f.quests, ...f.skyQuests]) for (const r of quest(q)?.rewards ?? []) out.add(r)
  }
  return [...out]
}

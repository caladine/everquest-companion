// maps/packQuests.ts — which quests an NPC is part of, and whose they are: the Cartographer's "Only for" menu on quest NPCs
// and guildmasters (owner, 2026-12-27: "they want the monk quest npcs only"). The class rule is the Quests tab's
// (`questClassSet`); nothing here reads a page's class words itself. Pure, node-tested.
//
// WHOSE A QUEST IS, as its page states it: 'only' a quest whose every class is one of those asked for; 'shared' one that
// names an asked class and other classes too; 'open' one open to all, or whose page states no class.

import type { ClassAbbr } from '@shared/classCombo'
import type { MobEntry, QuestEntry } from '@shared/types'
import { questClassSet } from '../../../../shared/quests/questBrowse'

/** The classes of one quest; null when it is open to all or states none. */
export type QuestFor = ReadonlySet<ClassAbbr> | null

/** How wide "a class's quest" is taken: each holds the ones before it. */
export type QuestScope = 'only' | 'shared' | 'open'
export const QUEST_SCOPES: readonly QuestScope[] = ['only', 'shared', 'open']

/** The class limits of the kinds that can have one; no class picked is no limit. */
export interface PackNarrow {
  questClasses: readonly ClassAbbr[]
  questScope: QuestScope
  gmClasses: readonly ClassAbbr[]
}
export const NO_NARROW: PackNarrow = { questClasses: [], questScope: 'only', gmClasses: [] }

/** The NPCs one "Quest Giver" cell names: "Master Niska (Monk), Nihilist Zeegarn (Necromancer)" is two. The cell itself is
 *  first, for a name with a comma of its own. */
export function giverNames(giver: string | undefined): string[] {
  if (giver === undefined) return []
  const parts = giver.split(/,\s*/).map((n) => n.replace(/\s*\([^)]*\)\s*$/, '').trim())
  return [...new Set([giver, ...parts])].filter((n) => n !== '')
}

export interface QuestIndex {
  byGiver: ReadonlyMap<string, readonly QuestEntry[]>
  byPage: ReadonlyMap<string, QuestEntry>
}

export function questIndex(quests: readonly QuestEntry[]): QuestIndex {
  const byGiver = new Map<string, QuestEntry[]>()
  const byPage = new Map<string, QuestEntry>()
  for (const q of quests) {
    byPage.set(q.page, q)
    for (const n of giverNames(q.giver)) {
      const here = byGiver.get(n)
      if (here === undefined) byGiver.set(n, [q])
      else here.push(q)
    }
  }
  return { byGiver, byPage }
}

/** Whose the quests of this NPC are: those it gives, and those its own page links. One whose quests no page of ours has is as good as unstated. */
export function questsOf(m: MobEntry, ix: QuestIndex): QuestFor[] {
  const quests = new Set(ix.byGiver.get(m.name) ?? [])
  for (const page of m.relatedQuests ?? []) {
    const q = ix.byPage.get(page)
    if (q !== undefined) quests.add(q)
  }
  return quests.size === 0 ? [null] : [...quests].map((q) => questClassSet(q.classes))
}

const fits = (set: QuestFor, asked: readonly ClassAbbr[], scope: QuestScope): boolean => {
  if (set === null) return scope === 'open'
  return scope === 'only' ? [...set].every((c) => asked.includes(c)) : asked.some((c) => set.has(c))
}

/** Does one of the quests suit the classes asked for? No class asked for is every quest. */
export const questsFit = (quests: readonly QuestFor[], asked: readonly ClassAbbr[], scope: QuestScope): boolean =>
  asked.length === 0 || quests.some((q) => fits(q, asked, scope))

/** The class a guildmaster trains, from the page's "GM Monk"; "GM Wizard OR GM Necromancer" is both. */
export const gmClasses = (m: MobEntry): ClassAbbr[] => (m.class ?? '').split(/\s+OR\s+/).flatMap((w) => (w.startsWith('GM ') ? [...(questClassSet([w.slice(3)]) ?? [])] : []))

// cleanup/purpose.ts — DOES A QUEST OR A RECIPE THAT TAKES THE ITEM STILL MATTER TO THIS PLAYER (fork #59; the owner:
// "items looted that have either no purpose, or not purpose that matters")? Each use comes back as one of three:
// it keeps the item, it is done with, or the app cannot tell, which is never the same as done with. Pure.

import type { ClassAbbr } from '../classCombo'
import { usableBy } from '../planner/bisSheet'
import { beatenBy, type BeatenAsk } from './beaten'
import { copyOf, type Copy } from './copies'
import type { ChainSkill, ItemChain } from './craftChain'
import { coveredBy, effectsOf, type FxHolder } from './effects'
import type { Verdict } from './reasons'
import type { CleanupQuest, CleanupWorld } from './types'
import type { ItemRowFacts } from '../itemUse'
import { sourceItemKey } from '../itemSources'

export interface Purpose {
  kind: 'quest' | 'recipe'
  name: string
  v: 'keep' | 'ask' | 'over'
  verdict: Verdict
  /** what the proof says of it */
  words: string
}

export interface PurposeAsk {
  world: CleanupWorld
  classes: readonly ClassAbbr[]
  /** base keys of what is held, worn and in the book included */
  heldKeys: ReadonlySet<string>
  beaten: BeatenAsk
  holders: readonly FxHolder[]
  /** what a thing's own reward or product comes to, each worked out once */
  memo: Map<string, Fated>
}

type Fate = 'have' | 'other' | 'beaten' | 'wanted' | 'notGear'

interface Fated {
  fate: Fate
  /** what beats it */
  by?: Copy
}

const byName = (a: string): string => sourceItemKey(a)

/** What an item the player could still get would be to them. */
export function fateOf(item: string, a: PurposeAsk): Fated {
  const key = byName(item)
  if (a.heldKeys.has(key)) return { fate: 'have' }
  const known = a.memo.get(key)
  if (known !== undefined) return known
  const copy = copyOf(a.world, item)
  const { row } = copy
  if (row === undefined) return { fate: 'notGear' }
  const lost = effectsOf(row).some((e) => coveredBy(e, a.holders, copy.id) === undefined)
  const b = beatenBy(copy, a.beaten)
  const fate: Fate = a.world.classes.length === 0 ? 'wanted' : !usableBy(row, a.classes, a.world.deity) ? 'other' : b.v === 'yes' && !lost ? 'beaten' : 'wanted'
  const out: Fated = { fate, ...(fate === 'beaten' ? { by: b.by[0] } : {}) }
  a.memo.set(key, out)
  return out
}

/** A collection piece the player does not have, among these. */
export function pieceWanted(items: readonly string[], a: PurposeAsk): string | undefined {
  return items.find((i) => a.world.piece(i)?.inBook === 'no' && !a.heldKeys.has(byName(i)))
}

const askQuest = (q: CleanupQuest, code: Verdict['code'], words: string, x?: string): Purpose => ({ kind: 'quest', name: q.name, v: 'ask', verdict: { code, ...(x === undefined ? {} : { x }) }, words })
const overQuest = (q: CleanupQuest, code: Verdict['code'], words: string): Purpose => ({ kind: 'quest', name: q.name, v: 'over', verdict: { code }, words })

const list = (classes: ReadonlySet<ClassAbbr>): string => [...classes].join(' ')

const usesOf = (f: ItemRowFacts): number => f.quests.length + f.skyQuests.length + f.recipes.length

/** What one reward makes of the quest. */
function byReward(q: CleanupQuest, r: string, a: PurposeAsk): Purpose {
  const { fate, by } = fateOf(r, a)
  const facts = a.world.factsOf(r)
  if (fate === 'notGear' || (facts === undefined && fate !== 'have' && fate !== 'wanted')) return askQuest(q, 'questUnclear', `not done, gives ${r}`)
  if (fate === 'wanted') return { kind: 'quest', name: q.name, v: 'keep', verdict: { code: 'questGives', x: r }, words: `gives ${r}` }
  if (facts !== undefined && usesOf(facts) > 0) return askQuest(q, 'questChain', `${r} has a use of its own`)
  if (fate === 'have') return overQuest(q, 'rewardHave', `you have ${r}`)
  return overQuest(q, 'rewardBeaten', fate === 'other' ? `${r} is not for your classes` : `${r} is beaten by your ${by === undefined ? 'gear' : nameAt(by)}`)
}

/** Its rewards one by one: the first that is wanted keeps the item. */
function byRewards(q: CleanupQuest, a: PurposeAsk): Purpose {
  const all = q.rewards.map((r) => byReward(q, r, a))
  return all.find((p) => p.v !== 'over') ?? all[0] ?? askQuest(q, 'questUnclear', 'not done, gives no item')
}

export const nameAt = (c: Pick<Copy, 'base' | 'plus'>): string => (c.plus > 0 ? `${c.base} +${String(c.plus)}` : c.base)

function questPurpose(name: string, a: PurposeAsk): Purpose {
  const q = a.world.quest(name)
  if (q === undefined) return { kind: 'quest', name, v: 'ask', verdict: { code: 'questUnclear' }, words: 'not known to the app' }
  if (q.epic) return askQuest(q, 'epic', 'an epic', q.classes instanceof Set ? list(q.classes) : 'class not known')
  const over = q.done && !q.repeat
  const piece = over ? undefined : pieceWanted(q.rewards, a)
  if (piece !== undefined) return askQuest(q, 'pieceLeads', `gives ${piece}, a collection piece you do not have`)
  const { classes } = q
  if (classes instanceof Set && a.world.classes.length > 0 && !a.classes.some((c) => classes.has(c))) return overQuest(q, 'otherClass', `${list(classes)} only`)
  if (over) return q.set ? askQuest(q, 'questSet', 'a set of quests, the app cannot tell which are done') : overQuest(q, 'questDone', 'done')
  return openQuest(q, a)
}

/** A quest of the player's own that is not over: kept by the setting, not clear, or by what it gives. */
function openQuest(q: CleanupQuest, a: PurposeAsk): Purpose {
  if (a.world.rules.quests && !q.done) return { kind: 'quest', name: q.name, v: 'keep', verdict: { code: 'questTodo', x: q.name }, words: 'not done yet' }
  if (q.classes === null) return askQuest(q, 'questUnclear', 'class not known')
  if (q.done) return askQuest(q, 'questRepeat', 'done, but can be repeated')
  if (q.set) return askQuest(q, 'questSet', 'a set of quests, not done')
  return byRewards(q, a)
}

function recipePurpose(c: ChainSkill, a: PurposeAsk): Purpose {
  const name = c.skill ?? 'Tradeskill'
  const how = c.recipes === 1 ? 'recipe' : 'recipes'
  const say = (v: Purpose['v'], verdict: Verdict, words: string): Purpose => ({ kind: 'recipe', name, v, verdict, words })
  if (a.world.rules.trade) return say('keep', { code: 'tradeKept' }, 'you keep tradeskill items')
  if (c.skill === undefined) return say('ask', { code: 'recipeUnclear' }, `${String(c.recipes)} ${how}, tradeskill not known`)
  const level = a.world.skill(c.skill)
  if (level === undefined) return say('ask', { code: 'levelUnset', x: name }, 'your level is not known')
  if (level === 'no') return say('over', { code: 'notSkill' }, 'not your tradeskill')
  if (c.max > level) return say('keep', { code: 'raises', x: name }, `${c.top} still raises you, ${String(c.max)}`)
  if (c.unrated > 0) return say('ask', { code: 'unrated', x: name }, `${String(c.unrated)} of ${String(c.recipes)} ${how} not rated`)
  return say('over', { code: 'trivial' }, `${String(c.recipes)} ${how}, all trivial by ${String(c.max)}, you ${String(level)}`)
}

/** What the chain ends in: a piece for the collection, gear worth having, an item a quest takes. */
function madePurpose(chain: ItemChain, a: PurposeAsk): Purpose[] {
  const out: Purpose[] = []
  const ask = (name: string, verdict: Verdict, words: string): void => void out.push({ kind: 'recipe', name, v: 'ask', verdict, words })
  const names = chain.made.map((r) => r.yieldItem ?? r.item)
  const piece = pieceWanted(names, a)
  if (piece !== undefined) ask(piece, { code: 'pieceLeads' }, `can end up as ${piece}, a collection piece you do not have`)
  const gear = names.find((n) => fateOf(n, a).fate === 'wanted')
  if (gear !== undefined) ask(gear, { code: 'makes', x: gear }, 'could be worth making')
  for (const r of chain.made) {
    const open = (r.quests ?? []).find((q) => questPurpose(q, a).v !== 'over')
    if (open === undefined) continue
    ask(open, { code: 'madeQuest' }, `takes ${r.item}, which it makes`)
    break
  }
  return out
}

/** The recipes a page names that the recipe book does not have: nothing says when they are trivial. */
function looseRecipes(f: ItemRowFacts, chain: ItemChain, a: PurposeAsk): ChainSkill[] {
  const missing = f.recipes.filter((r) => !chain.direct.has(byName(r)))
  const bare = f.ingredient === true && chain.skills.length === 0 && missing.length === 0
  if (missing.length === 0 && !bare) return []
  const skills = f.tradeskills.filter((t) => a.world.skill(t) !== 'no')
  if (f.tradeskills.length > 0 && skills.length === 0) return f.tradeskills.map((skill) => ({ skill, recipes: missing.length || 1, max: 0, top: '', unrated: 1 }))
  return [{ ...(skills[0] === undefined ? {} : { skill: skills[0] }), recipes: missing.length || 1, max: 0, top: '', unrated: missing.length || 1 }]
}

function recipePurposes(item: string, f: ItemRowFacts, a: PurposeAsk): Purpose[] {
  const chain = a.world.chain.of(item)
  const all = [...chain.skills, ...looseRecipes(f, chain, a)].map((c) => recipePurpose(c, a))
  if (all.length === 0 || all.some((p) => p.v === 'keep') || all.every((p) => p.verdict.code === 'notSkill')) return all
  return [...all, ...madePurpose(chain, a)]
}

/** Every quest and recipe that takes the item, and what each comes to. */
export function purposesOf(item: string, f: ItemRowFacts, a: PurposeAsk): Purpose[] {
  const epics = a.world.epicsOf(item)
  const epic: Purpose[] = epics.length === 0 ? [] : [{ kind: 'quest', name: 'Epic', v: 'ask', verdict: { code: 'epic', x: epics.join(', ') }, words: epics.join(', ') }]
  const quests = [...new Set([...f.skyQuests.map((q) => q.split(' · ').pop() ?? q), ...f.quests])]
  return [...epic, ...quests.map((q) => questPurpose(q, a)), ...recipePurposes(item, f, a)]
}

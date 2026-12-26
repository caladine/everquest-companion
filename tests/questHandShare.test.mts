// One hand-in in the log counts for one step (2026-12-26, src/shared/quests/questHandShare.ts): Taskmaster Earring gives
// a Brass Earring to three slaves all named "an elven slave", and one earring given ticked all three.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestHandInEvidence, type QuestProgressState, type QuestStep } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const PACK = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>((questsJson.quests as QuestEntry[]).map((q) => [q.page, q]))

const gave = (npc: string, item: string, count = 1, ts = 1000): QuestHandInEvidence => ({ ts, npc, item, count })

const real = (page: string, handIns: QuestHandInEvidence[], progress: QuestProgressState = EMPTY_QUEST_PROGRESS): QuestGraph =>
  buildQuestGraph({
    quests: [must(CAT, page)],
    catalog: (p) => CAT.get(p),
    details: PACK.details,
    items: PACK.items,
    npcs: PACK.npcs,
    evidence: { ...EMPTY_QUEST_EVIDENCE, handIns },
    progress,
    options: { countKey: questCountKey }
  })

const TASK = 'Taskmaster Earring'
const ELVEN = ['i:a tattered cloth note', 'i:a faded wedding cloth', 'i:a ragged cloth note']
const states = (g: QuestGraph, keys: readonly string[]): string[] => keys.map((k) => (must(g.byKey, k).state === 'done' ? 'done' : 'open'))

test('one earring given to an elven slave is one of the three steps, the first on the page', () => {
  const g = real(TASK, [gave('an elven slave', 'Brass Earring')])
  assert.deepEqual(states(g, ELVEN), ['done', 'open', 'open'])
  assert.equal(must(g.byKey, 'i:brass earring').needLeft, 5)
  assert.deepEqual(states(real(TASK, [gave('an elven slave', 'Brass Earring'), gave('an elven slave', 'Brass Earring', 1, 2000)]), ELVEN), ['done', 'done', 'open'])
  assert.deepEqual(states(real(TASK, [gave('an elven slave', 'Brass Earring', 3)]), ELVEN), ['done', 'done', 'done'])
})

test('a step the player unticked takes no copy: the next one gets it', () => {
  const g = real(TASK, [gave('an elven slave', 'Brass Earring')], { ...EMPTY_QUEST_PROGRESS, ticks: { [`${TASK}|${ELVEN[0]}`]: false } })
  assert.deepEqual(states(g, ELVEN), ['open', 'done', 'open'])
})

test('a step the player ticked takes no copy: the ones logged after it are the next steps', () => {
  const ticked = { ...EMPTY_QUEST_PROGRESS, ticks: { [`${TASK}|${ELVEN[0]}`]: true } }
  const g = real(TASK, [gave('an elven slave', 'Brass Earring')], ticked)
  assert.deepEqual(states(g, ELVEN), ['done', 'done', 'open'])
  assert.equal(must(g.byKey, 'i:brass earring').needLeft, 4)
})

test('two ways to finish a quest with one item are not shared: the log cannot tell which', () => {
  const necklace = real('The Emissary', [gave('Emissary Glib', 'Frog Eye Necklace')])
  assert.deepEqual(states(necklace, ['r:The Emissary']), ['done'])
  assert.deepEqual(states(real('Mining Caps', [gave('a skeleton', 'Useless Cloth Cap')]), ['r:Mining Caps']), ['done'])
})

test('one trade of four teeth is the step that takes four, not the one-tooth step before it', () => {
  const steps = ['i:piranha bag', 'r:The Fishslayers']
  const fish = (...counts: number[]): string[] => states(real('The Fishslayers', counts.map((n, i) => gave('Marshal Lanena', 'Piranha Tooth', n, 1000 + i))), steps)
  assert.equal(fish(4)[1], 'done')
  assert.deepEqual(fish(1), ['done', 'open'])
  assert.deepEqual(fish(1, 4), ['done', 'done'])
  assert.deepEqual(fish(1, 3), ['done', 'open'])
})

test('one of the first three canines is not the fourth', () => {
  const root = 'r:Drolvarg Teeth'
  assert.deepEqual(states(real('Drolvarg Teeth', [gave('Captain Nealith', 'canine')]), [root]), ['open'])
  assert.deepEqual(states(real('Drolvarg Teeth', [gave('Captain Nealith', 'canine', 3)]), [root]), ['open'])
  assert.deepEqual(states(real('Drolvarg Teeth', [gave('Captain Nealith', 'canine', 3), gave('Captain Nealith', 'canine')]), [root]), ['done'])
})

test('one hand-in drawn as a node per item it gives is one hand-in', () => {
  const g = real('Wizard Epic Quest', [gave('Kandin Firepot', 'Green Oil')])
  assert.deepEqual(states(g, ['i:note to arantir', 'i:staff of gabstik']), ['done', 'done'])
})

test('a list of options keeps reading each step on its own', () => {
  const g = real('Lambent Armor Quests', [gave('Gardern', 'Lambent Stone'), gave('Gardern', 'Sapphire', 2)])
  const both = g.nodes.filter((n) => n.kind === 'hand' && n.npc === 'Gardern' && n.item === 'Lambent Sapphire')
  assert.equal(both.length, 2)
  assert.ok(both.every((n) => n.state === 'done'))
})

const quest = (steps: QuestStep[], handIns: QuestHandInEvidence[]): QuestGraph =>
  buildQuestGraph(input([entry('Q', { rewards: [{ name: 'Hat' }] })], { details: { Q: detailWith(steps) }, evidence: { ...EMPTY_QUEST_EVIDENCE, handIns }, options: { countKey: questCountKey } }))
const stepNode = (g: QuestGraph, id: string): string => (g.nodes.find((n) => n.step?.id === id)?.state === 'done' ? 'done' : 'open')

test('a step taking more things is proved by its other items, whatever the order', () => {
  const steps = [
    step({ id: 'one', part: 'A', kind: 'give', text: 'Give a Rune to Gus', npc: 'Gus', gives: [{ item: 'Rune' }], receives: ['Left Shoe'] }),
    step({ id: 'two', part: 'B', kind: 'give', text: 'Give a Rune and a Ruby to Gus', npc: 'Gus', gives: [{ item: 'Rune' }, { item: 'Ruby' }], receives: ['Right Shoe'] }),
    step({ id: 'end', part: 'C', kind: 'give', text: 'Give both', npc: 'Ann', gives: [{ item: 'Left Shoe' }, { item: 'Right Shoe' }], receives: ['Hat'] })
  ]
  const both = quest(steps, [gave('Gus', 'Rune'), gave('Gus', 'Ruby')])
  assert.deepEqual([stepNode(both, 'one'), stepNode(both, 'two')], ['open', 'done'])
  const alone = quest(steps, [gave('Gus', 'Rune')])
  assert.deepEqual([stepNode(alone, 'one'), stepNode(alone, 'two')], ['done', 'open'])
})

test('an item only one step takes is read as for that step alone, though the NPC takes other things too', () => {
  const heads = ['A Froglok Head', 'Froglok Head', "Soldier's Pike"].map((item) => gave('Warlord Hikyg', item))
  assert.deepEqual(states(real('Warrior Pike Quests', heads), ['i:trooper head plans']), ['done'])
})

test('an item the NPC hands back is not used up', () => {
  const steps = [
    step({ id: 'show', part: 'A', kind: 'give', text: 'Give the Seal to Gus, he hands it back with a Key', npc: 'Gus', gives: [{ item: 'Seal' }], receives: ['Seal', 'Key'] }),
    step({ id: 'end', part: 'A', kind: 'give', text: 'Give the Seal and the Key to Gus', npc: 'Gus', gives: [{ item: 'Seal' }, { item: 'Key' }], receives: ['Hat'] })
  ]
  assert.equal(stepNode(quest(steps, [gave('Gus', 'Seal'), gave('Gus', 'Key')]), 'end'), 'done')
})

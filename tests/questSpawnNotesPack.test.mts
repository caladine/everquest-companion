// Two data faults found on 2026-12-27 beside a player's Whistling Fists guide, on the shipped pack: the caution about the
// jailed Veltar's placeholder stood on the step for the Veltar in the Dreadlands (questSpawnNotes.ts, a name the page's
// line gives another NPC), and "a pair of Intact Pygmy Brute Choppers", one item, was asked for twice (Kwinn's Quest).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'

const FULL = hydrateQuestPack({ details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests })
const RCAT = new Map<string, QuestEntry>(questsJson.quests.map((x) => [x.page, x as QuestEntry]))
const SHACKLES = 'Monk Shackle Quests'
const CRAZED = /placeholder is a KOS a crazed iksar slave/

test("the jailed Veltar's placeholder is told on the jail's step, not on the one in the Dreadlands", () => {
  const told = (FULL.details[SHACKLES].steps ?? []).filter((s) => CRAZED.test(s.note ?? ''))
  assert.deepEqual(told.map((s) => [s.npc, s.zone]), [['an iksar slave', 'Temple of Droga']])
  const ask = (FULL.details[SHACKLES].steps ?? []).filter((s) => s.npc === 'Veltar' && s.zone === 'The Dreadlands')
  assert.ok(ask.length > 0)
  assert.ok(ask.some((s) => /394, -4383, 43/.test(s.note ?? '')), 'its own place stays')
})

test('with the story talks off, the drawn chart still tells it, at the jail and nowhere else', () => {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  const g = buildQuestGraph({ quests: [must(RCAT, SHACKLES)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([SHACKLES]), progress: { ticks: {}, plan: [SHACKLES], pins: [] }, evidence, options: { countKey: questCountKey } })
  const told = g.nodes.filter((n) => CRAZED.test(JSON.stringify(n)))
  assert.deepEqual(told.map((n) => [n.key, n.kind, n.zone]), [['i:shackle of steel', 'hand', 'Temple of Droga']])
  assert.equal(told[0].warn, 'the crazed one is KOS and will eat your items')
})

test("Kwinn's Quest asks for one Intact Pygmy Brute Choppers: \"a pair of\" is the item, not a count", () => {
  const d = FULL.details["Kwinn's Quest"]
  const asked = [...(d.handIns ?? []), ...(d.steps ?? []).flatMap((s) => s.gives ?? [])].filter((x) => x.item === 'Intact Pygmy Brute Choppers')
  assert.deepEqual(asked.map((x) => x.count ?? 1), [1, 1])
})

// Monk Epic Quest's two NPCs named Kaiaren (owner, 2026-12-17): the mad one in the undead ruins takes the book first and
// hands it back; the sane one spawns at the lake hut (p305, p2470), turns it into the Book of Celestial Fists, then takes
// that book and the Demon Fangs for the epic. The card names each by the page's word ("To: mad Kaiaren"), each hand-in
// states its own spot (an owner-format override written by an agent: scripts/sources/quest-review/15741.json), and the
// walkthrough's "Do NOT hand this book in yet" NOTE sits on the sane hand-in, not the mad one.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questFocus, questFocusToWords } from '../src/shared/quests/questFocus'
import { questNpcQualifier } from '../src/shared/quests/questNpcQualifier'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestDetailIndex } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { locFault } from '../scripts/sources/questReviewValidate'
import { pageHaystack } from '../scripts/sources/questReviewText'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
const PAGE = 'Monk Epic Quest'
const MAD = '8f2c2bb0'
const SANE = '0f667895'
const FINAL = '72349305'

function graph() {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(CAT, PAGE)], catalog: (p) => CAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([PAGE]), progress: { ticks: {}, plan: [PAGE], pins: [] }, evidence, options: { countKey: questCountKey } })
}

test('the page word before a shared NPC name tells the two apart; one word, or none, says nothing', () => {
  assert.equal(questNpcQualifier(FULL.details, PAGE, MAD), 'mad')
  assert.equal(questNpcQualifier(FULL.details, PAGE, SANE), 'sane')
  assert.equal(questNpcQualifier(FULL.details, PAGE, FINAL), 'sane')
  const one: QuestDetailIndex = {
    Q: {
      pageId: 1,
      pageRev: 1,
      steps: [
        { id: 'a', order: 0, kind: 'give', npc: 'Guard Helminth', text: 'Give the seal to Guard Helminth' },
        { id: 'b', order: 1, kind: 'kill', npc: 'Guard Helminth', text: 'Kill Guard Helminth' },
        { id: 'c', order: 2, kind: 'talk', npc: 'Guard Helminth', text: 'Hail the angry Guard Helminth' }
      ]
    } as never
  }
  // "to" and "kill" are no qualifier; "angry" alone has nothing to be told apart from
  assert.equal(questNpcQualifier(one, 'Q', 'c'), undefined)
  assert.equal(questNpcQualifier(one, 'Q', 'a'), undefined)
})

test('Monk Epic: the mad hand-in is at the ruins, the sane ones at the lake hut, and the cards say which Kaiaren', () => {
  const g = graph()
  const ctx = { byKey: g.byKey, details: FULL.details, items: FULL.items, npcs: FULL.npcs }
  const steps = FULL.details[PAGE]?.steps ?? []
  const at = (id: string) => steps.find((s) => s.id === id)?.loc
  assert.deepEqual(at(MAD), { y: -1609, x: -2679 })
  assert.deepEqual(at(SANE), { y: 305, x: 2470 })
  assert.deepEqual(at(FINAL), { y: 305, x: 2470 })
  const node = (id: string) => must(new Map(g.nodes.flatMap((n) => (n.step?.id === id ? [[id, n]] : []))), id)
  assert.match(questFocusToWords(questFocus(node(MAD), ctx as never)), /^To: mad Kaiaren/)
  assert.match(questFocusToWords(questFocus(node(SANE), ctx as never)), /^To: sane Kaiaren/)
  // the walkthrough's NOTE on the sane hand-in ("Do NOT hand this book in yet") is not on the mad one
  assert.equal((node(MAD).pageWarns ?? []).length, 0)
  assert.ok((node(SANE).pageWarns ?? []).some((w) => /Do NOT hand this book in yet/.test(w)))
  // the final hand-in takes both pieces and warns about mad Kaiaren
  assert.deepEqual((node(FINAL).gives ?? []).map((x) => x.item).sort(), ['Book of Celestial Fists', 'Demon Fangs'])
  assert.match(node(FINAL).warn ?? '', /mad Kaiaren/)
})

test("an owner step's loc stands only on the page's own numbers", () => {
  const hay = pageHaystack('He is located at Loc -1609, -2679. Sane spawns at p305, p2470.')
  assert.equal(locFault({ y: -1609, x: -2679 }, hay), undefined)
  assert.equal(locFault({ y: 305, x: 2470 }, hay), undefined)
  assert.equal(locFault({ y: 30, x: 2470 }, hay), 'its numbers are not on the page')
})

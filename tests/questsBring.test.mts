// THE PLAN'S BRING LIST AND ITS EITHER/OR (plan W11, owner 2026-12-22: "Queue it all and do it all"): what the open steps
// need carried, by zone in the travel plan's order (shared/quests/questBring.ts), and with Optional steps on, the steps
// of a way not picked as one side of a choice (`QuestGraph.orSteps`), not more to do. The shipped quest pack: the Warrior
// Epic Quest, whose hand-in to Denken Strongpick is the other way to the Ancient Sword Blade (questsOtherWays.test.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { questBringList, questBringSummary } from '../src/shared/quests/questBring'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import { questOrStepTitle, questPlanStats, questStillToGet, questZoneGroups } from '../src/shared/quests/questPlan'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const PACK = hydrateQuestPack({ details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests })
const CAT = new Map<string, QuestEntry>(questsJson.quests.map((q) => [q.page, q as QuestEntry]))
const WARRIOR = 'Warrior Epic Quest'

const graph = (optional: boolean, held: Record<string, number> = {}): QuestGraph =>
  buildQuestGraph({
    quests: [must(CAT, WARRIOR)],
    catalog: (p) => CAT.get(p),
    details: PACK.details,
    items: PACK.items,
    npcs: PACK.npcs,
    inPlan: new Set([WARRIOR]),
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [WARRIOR] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held },
    options: { countKey: questCountKey, optionalSteps: optional }
  })

test('Bring: the hand-ins and the combine container, by zone in the travel plan order', () => {
  const g = graph(false)
  const bring = questBringList(g)
  const order = questZoneGroups(g).map((z) => z.zone ?? '')
  const zones = bring.map((z) => z.zone ?? '')
  assert.deepEqual(zones, order.filter((z) => zones.includes(z)), 'the travel plan order')
  const tenal = bring.find((z) => z.zone === 'The Eastern Plains of Karana')
  assert.ok(tenal?.lines.some((l) => l.kind === 'hand-in' && l.label === 'Heart of Frost' && l.to === 'Tenal Redblade'))
  assert.deepEqual(bring.at(-1)?.lines.map((l) => [l.kind, l.label]), [['container', 'Red Scabbard']])
  assert.equal(bring.at(-1)?.zone, undefined, 'no fixed zone last')
  assert.ok(bring.every((z) => z.lines.every((l) => l.or === undefined)), 'one way drawn: no either/or')
  assert.match(questBringSummary(bring), /^\d+ things in \d+ zones$/)
})

test('a thing in hand says so', () => {
  const held = questBringList(graph(false, { 'heart of frost': 1 })).flatMap((z) => z.lines).find((l) => l.label === 'Heart of Frost')
  assert.equal(held?.done, true)
  const not = questBringList(graph(false)).flatMap((z) => z.lines).find((l) => l.label === 'Heart of Frost')
  assert.equal(not?.done, false)
})

test('Optional steps on: the way not picked is one side of an either/or, not more to carry or to do', () => {
  const off = graph(false)
  const on = graph(true)
  assert.equal(off.orSteps, undefined)
  const or = Object.keys(on.orSteps ?? {})
  assert.equal(or.length, 4, 'the hand-in to Denken Strongpick and the three things it takes')
  assert.ok(Object.values(on.orSteps ?? {}).every((w) => w === 'kill Denken Strongpick in The Ocean of Tears'))
  // the one hover the List's "· or" and the graph box's "or · " both wear (owner Q31, 2026-12-22)
  assert.equal(questOrStepTitle('kill Denken Strongpick in The Ocean of Tears'), 'One way of two: you can kill Denken Strongpick in The Ocean of Tears instead')
  const denken = questBringList(on).flatMap((z) => z.lines).filter((l) => l.to === 'Denken Strongpick')
  assert.ok(denken.length > 0 && denken.every((l) => l.or !== undefined))
  assert.equal(questBringSummary(questBringList(on)), questBringSummary(questBringList(off)), 'the summary counts no side of a choice')
  // the travel plan's "N to do", the step totals and Still to get count no side of a choice
  const open = (g: QuestGraph): number => questZoneGroups(g).reduce((s, z) => s + z.open, 0)
  assert.equal(open(on), open(off))
  assert.equal(questPlanStats(on, [WARRIOR]).stepsTotal, questPlanStats(off, [WARRIOR]).stepsTotal)
  assert.deepEqual(questStillToGet(on, [WARRIOR], PACK.items).map((r) => r.item).sort(), questStillToGet(off, [WARRIOR], PACK.items).map((r) => r.item).sort())
})

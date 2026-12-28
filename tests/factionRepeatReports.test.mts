// Queue item 8 (owner 2026-12-22: "Queue it all and do it all"): turn-ins to max a faction, or to a chosen rung. The
// example case is the Shaman Epic's Truespirit through the Shadow Knight Epic's Marl Kastane loop, +5 a turn-in as
// players report it (scripts/sources/quest-observations/15208.json), which the wiki page states no amount for. Built
// from the committed catalog, as the Factions tab builds it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildFactionWorkIndex, factionWorkFor } from '../src/renderer/src/features/factions/factionQuests'
import { FACTION_TIER_FLOORS } from '../src/renderer/src/features/factions/factionTiers'
import { FACTION_REPEAT_REPORTS, withReportedRepeats } from '../src/shared/factionRepeatReports'
import { factionWays } from '../src/shared/factionWays'
import { plannerItems, plannerRungs, plannerSides, plannerToMax, plannerToReach, refTurnIn } from '../src/shared/factionPlanner'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import type { QuestData, QuestEntry } from '../src/shared/types'

const QUESTS = (questsJson as QuestData).quests
const SK = 'Shadow Knight Epic Quest'

test('every report names a page the catalog has, and a page the wiki reads no repeat step for yet', () => {
  for (const r of FACTION_REPEAT_REPORTS) {
    const q = QUESTS.find((x) => x.page === r.page)
    assert.ok(q !== undefined, `${r.page} is in quests.json`)
    assert.equal(q.repeatStep, undefined, `${r.page}: the wiki reads a step now; retire the report`)
    assert.ok(r.step.reported !== undefined && r.step.reported.note !== '' && r.step.reported.source !== '')
  }
})

test('Truespirit: the Marl Kastane loop is a repeatable +5 raise any class can do, marked as a player report', () => {
  const sk = QUESTS.find((q) => q.page === SK)
  assert.deepEqual(sk?.factions, [{ name: 'Truespirit', plain: true, up: true }], 'the page itself states no amount')
  const work = factionWorkFor('truespirit', buildFactionWorkIndex(QUESTS))
  const loop = work?.raise.find((r) => r.page === SK)
  assert.ok(loop !== undefined)
  assert.equal(loop.giver, 'Marl Kastane')
  assert.equal(loop.startZone, 'Kerra Isle')
  assert.deepEqual(loop.items, ['Note to Marl'])
  assert.equal(loop.amount, 5)
  assert.equal(loop.repeatable, true)
  assert.equal(loop.classes, undefined, 'a Shaman runs it: the Shadow Knight class list does not apply')
  assert.match(loop.reported ?? '', /\+8 in a faction bonus week/)
  // it leads the list: the only sure repeat for Truespirit
  assert.equal(work?.raise[0]?.page, SK)
})

test('the wiki wins: a page with its own repeat step keeps it', () => {
  const own: QuestEntry = {
    name: SK,
    page: SK,
    factions: [{ name: 'Truespirit', up: true }],
    repeatable: true,
    repeatStep: { giver: 'Someone Else', items: ['Other'], factions: [{ name: 'Truespirit', up: true, amount: 2 }] }
  }
  assert.equal(withReportedRepeats([own])[0], own)
  const loop = factionWorkFor('truespirit', buildFactionWorkIndex([own]))?.raise[0]
  assert.equal(loop?.giver, 'Someone Else')
  assert.equal(loop?.reported, undefined)
})

test('turn-ins to max and to a rung: Truespirit at 1,000 of 2,000 is 200 to max, 20 to ally, 200 Notes to Marl', () => {
  const loop = factionWorkFor('truespirit', buildFactionWorkIndex(QUESTS))?.raise.find((r) => r.page === SK)
  assert.ok(loop !== undefined)
  const way = factionWays({ faction: 'Truespirit', toMax: 1000, quests: [loop], kills: [] })[0]
  assert.equal(way?.repeats, 200)
  assert.equal(way?.reported, loop.reported)

  const turnIn = refTurnIn(loop)
  const rows = [{ name: 'Truespirit', standing: 1000, cap: 2000 }]
  const side = plannerSides(turnIn.factions, rows)[0]
  assert.equal(side?.each, 5)
  assert.equal(plannerToMax(side), 200)
  assert.deepEqual(plannerRungs(side, FACTION_TIER_FLOORS).map((r) => r.faction), ['ally'])
  assert.equal(plannerToReach(side, 1100), 20)
  assert.deepEqual(plannerItems(turnIn.gives, 200), [{ item: 'Note to Marl', count: 200 }])
})

test('rungs: from Dubious every rung up to the cap, lowest first; none past a cap under ally; none without a change', () => {
  const at = (standing: number, cap: number, each: number | undefined) => ({ faction: 'X', up: true, ...(each === undefined ? {} : { each }), row: { standing, cap } })
  assert.deepEqual(plannerRungs(at(-300, 2000, 5), FACTION_TIER_FLOORS).map((r) => r.faction), ['apprehensive', 'indifferent', 'amiably', 'kindly', 'warmly', 'ally'])
  // a Truespirit without a Shaman in the group caps at 1900 (observation 15208): ally (1100) still sits under it
  assert.deepEqual(plannerRungs(at(800, 1900, 5), FACTION_TIER_FLOORS).map((r) => r.faction), ['ally'])
  assert.deepEqual(plannerRungs(at(800, 1000, 5), FACTION_TIER_FLOORS), [])
  assert.deepEqual(plannerRungs(at(800, 2000, undefined), FACTION_TIER_FLOORS), [])
  // reached already: 0; a rung above the cap counts to the cap
  assert.equal(plannerToReach(at(1200, 2000, 5), 1100), 0)
  assert.equal(plannerToReach(at(-60, 1000, 5), 1100), 212)
  assert.equal(plannerToReach({ faction: 'X', up: true, each: 5 }, 1100), undefined)
})

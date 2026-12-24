// "Needed here" (shared/zoneNeeds.ts; plan 2026-12-22-competitor-features.md W8): what the player's plans need in the
// zone they stand in, grouped by source. Real rows: the committed mob catalog's Plane of Sky and Kerra Island mobs and
// their drops, the Sky quests (posky.json), the quest catalog's givers (quests.json), the unlock rulebook, and the
// owner's Slayer dump of 2026-09-28 (tests/fixtures/slayer-open-Achievements.txt). The plan graph is hand-made, as
// the Quests tab's This zone test makes it (questsPlanHere.test.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ConNeedLookups } from '../src/shared/conNeeds'
import { mobKey } from '../src/shared/mobKey'
import type { MobEntry } from '../src/shared/mobTypes'
import { parseAchievementsDump } from '../src/shared/outputs/achievements'
import { slayerRecord } from '../src/shared/outputs/slayer'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import type { QuestNpcIndex } from '../src/shared/quests/types'
import { NO_CAP, counterId, planZones, slayerMobs, slayerTarget } from '../src/shared/slayer/slayerPlan'
import { TASK_PARTS, nameKey } from '../src/shared/unlocks/unlockGraph'
import { UNLOCK_RULES } from '../src/shared/unlocks/unlockRules.generated'
import { unlocksFromRules, type Unlock, type UnlockNeed } from '../src/shared/unlocks/unlocks'
import { zoneShortNameFromCatalog } from '../src/shared/zones'
import { EMPTY_ZONE_NEEDS, zoneNeedDropGroups, zoneNeedDrops, zoneNeedMobs, zoneNeedSlayer, zoneNeedSteps, zoneNeedUnlocks, zoneNeedsCount, zoneNeedsEmpty, zoneSlayerHere, type ZoneNeedsMob } from '../src/shared/zoneNeeds'

const DATA = join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'data', 'eqlegends')
const json = <T,>(name: string): T => JSON.parse(readFileSync(join(DATA, name), 'utf8')) as T

const CATALOG = json<{ mobs: (MobEntry & { drops?: string[] })[] }>('mobs.json').mobs
const SKY = json<{ quests: { className: string; name: string; giver?: string; reward?: string; items: { name: string; who: string[] }[] }[] }>('posky.json').quests
const QUESTS = json<{ quests: { name: string; giver?: string }[] }>('quests.json').quests

/** A zone's catalog mobs and their wiki drops, as the zone pack holds them. */
const zoneMobs = (zone: string): ZoneNeedsMob[] => CATALOG.filter((m) => (m.zones ?? []).includes(zone)).map((m) => ({ name: m.name, drops: m.drops ?? [] }))

const SKY_MOBS = zoneMobs('Plane of Sky')
const KERRA_MOBS = zoneMobs('Kerra Island')

test('the zones hold the mobs the rows below are about', () => {
  assert.ok(SKY_MOBS.some((m) => m.name === 'Cilin Spellsinger'), 'the Bard Sky quest giver stands in the Plane of Sky')
  assert.ok(SKY_MOBS.some((m) => m.name === 'a gorgalask' && m.drops.includes('Spiroc Feathers')))
  assert.ok(KERRA_MOBS.length > 0)
})

test('drops: only what a plan still needs, once per item with every mob here that drops it, plan order', () => {
  const look: ConNeedLookups = {
    quest: (item) => (item === 'Spiroc Feathers' ? { need: 3, have: 1, quests: ['Spiroc Wings'] } : undefined),
    sky: (item) => (item === 'Lightning Rod' ? ['Wizard: Wizard Test of Lightning'] : undefined),
    wish: (item) => item === 'Crown of Elemental Mastery'
  }
  const drops = zoneNeedDrops(SKY_MOBS, look)
  assert.deepEqual(
    drops.map((d) => [d.item, d.why]),
    [
      ['Spiroc Feathers', 'quest'],
      ['Lightning Rod', 'sky'],
      ['Crown of Elemental Mastery', 'wish']
    ]
  )
  assert.equal(drops[0].have, 1)
  assert.equal(drops[0].need, 3)
  assert.equal(drops[0].for, 'Spiroc Wings')
  // Two Sky mobs drop the crown and the rod: both are named, each once.
  const crownBy = SKY_MOBS.filter((m) => m.drops.includes('Crown of Elemental Mastery')).map((m) => m.name)
  assert.ok(crownBy.length >= 2)
  assert.deepEqual(drops[2].mobs, crownBy)
  assert.deepEqual(zoneNeedDrops(SKY_MOBS, {}), [], 'no plan, nothing listed')
  // the card's groups: one per plan, Sky first (the Plane of Sky is the only zone with Sky items), empty ones left out
  assert.deepEqual(
    zoneNeedDropGroups(drops).map((g) => [g.title, g.rows.map((d) => d.item)]),
    [
      ['Sky items', ['Lightning Rod']],
      ['Quest items', ['Spiroc Feathers']],
      ['Wish list', ['Crown of Elemental Mastery']]
    ]
  )
})

test('a held-in-full quest item is not needed; the wish list still counts it', () => {
  const look: ConNeedLookups = { quest: () => ({ need: 1, have: 1, quests: ['Q'] }), wish: (item) => item === 'Spiroc Feathers' }
  assert.deepEqual(zoneNeedDrops(SKY_MOBS, look).map((d) => [d.item, d.why]), [['Spiroc Feathers', 'wish']])
})

// The Unlocks tab's givers, as the renderer's `unlockNeedGivers` reads them: a Sky reward's quest giver, a task's quests'.
const giversOf = (u: Unlock, n: UnlockNeed): string[] => {
  if (n.kind === 'reward') {
    const fold = (s: string): string => s.toLowerCase().replace(/\s+/g, '')
    return SKY.filter((q) => fold(q.className) === fold(u.name) && q.reward === n.subject && q.giver !== undefined).map((q) => q.giver as string)
  }
  if (n.kind !== 'task') return []
  const parts = TASK_PARTS[n.subject] ?? [n.subject]
  return parts.flatMap((p) => QUESTS.filter((q) => nameKey(q.name) === nameKey(p) && q.giver !== undefined).map((q) => q.giver as string))
}

test('unlocks: a closed class unlock whose Sky reward is handed out here; an open one is left out', () => {
  const book = unlocksFromRules(UNLOCK_RULES)
  const all = [...book.races, ...book.classes, ...book.deities]
  const here = zoneNeedUnlocks(all, giversOf, SKY_MOBS.map((m) => m.name))
  const bard = here.find((u) => u.kind === 'class' && u.name === 'Bard')
  assert.ok(bard !== undefined, 'the Bard unlock')
  assert.ok(bard.lines.includes('Mask of Song'))
  assert.ok(bard.givers.includes('Cilin Spellsinger'))
  assert.ok(here.every((u) => u.kind === 'class'), 'no race or deity unlock is handed out in the Plane of Sky')
  const opened = all.map((u) => (u.kind === 'class' && u.name === 'Bard' ? { ...u, open: true } : u))
  assert.equal(zoneNeedUnlocks(opened, giversOf, SKY_MOBS.map((m) => m.name)).some((u) => u.name === 'Bard'), false)
  const done = all.map((u) => (u.kind === 'class' && u.name === 'Bard' ? { ...u, needs: u.needs.map((n) => ({ ...n, done: true })) } : u))
  assert.equal(zoneNeedUnlocks(done, giversOf, SKY_MOBS.map((m) => m.name)).some((u) => u.name === 'Bard'), false, 'every line done')
})

test('unlocks: the Kerran race task is handed out on Kerra Island, by its quests\' givers', () => {
  const book = unlocksFromRules(UNLOCK_RULES)
  const here = zoneNeedUnlocks(book.races, giversOf, KERRA_MOBS.map((m) => m.name))
  const kerran = here.find((u) => u.name === 'Kerran')
  assert.ok(kerran !== undefined, `Kerran among ${here.map((u) => u.name).join(', ')}`)
  assert.deepEqual(kerran.lines, ['Aid the Kerrans of Kerra Isle'])
  assert.ok(kerran.givers.length > 0)
  assert.equal(zoneNeedUnlocks(book.races, giversOf, SKY_MOBS.map((m) => m.name)).length, 0)
})

const RACES = json<{ races: Record<string, string[]> }>('mobRaces.json').races
const RACE_OF = new Map<string, string>()
for (const [race, pages] of Object.entries(RACES)) for (const page of pages) RACE_OF.set(page, race)
const SLAYER_MOBS = slayerMobs(CATALOG, (page) => RACE_OF.get(page))
const NEW = slayerRecord(parseAchievementsDump(readFileSync(join(import.meta.dirname, 'fixtures', 'slayer-open-Achievements.txt'), 'utf8')))

test('Slayer: a picked counter with a mob in this zone, by the plan\'s own zone row; an unpicked or finished one is not', () => {
  const bats = NEW.counters.find((c) => c.achievement === 'Bat Country!')
  assert.ok(bats !== undefined)
  const target = slayerTarget(bats)
  const zones = planZones(SLAYER_MOBS, [target], NO_CAP)
  const row = zones[0]
  assert.ok(row !== undefined && row.mobs.length > 0, 'some zone has bats')
  const pick = { id: counterId(bats), achievement: bats.achievement, label: bats.label, left: bats.need - bats.have }
  const here = zoneNeedSlayer([pick], row)
  assert.deepEqual(here.map((s) => [s.achievement, s.left]), [['Bat Country!', 1]])
  assert.deepEqual(here[0].mobs, [...new Set(row.mobs.map((m) => m.name))])
  assert.deepEqual(zoneNeedSlayer([{ ...pick, left: 0 }], row), [], 'finished')
  assert.deepEqual(zoneNeedSlayer([pick], undefined), [], 'no row for this zone')
  // a zone whose catalog mobs count toward nothing picked has no row
  const sky = zoneShortNameFromCatalog('Plane of Sky')
  assert.equal(zones.some((z) => z.short === sky), false)
  // the whole zone join the card runs: the catalog's mobs filed under the zone, the picks, the plan's row
  assert.ok(row.short !== null)
  assert.deepEqual(zoneSlayerHere(SLAYER_MOBS, row.short, [{ ...pick, target }], NO_CAP).map((s) => s.achievement), ['Bat Country!'])
  assert.deepEqual(zoneSlayerHere(SLAYER_MOBS, row.short, [], NO_CAP), [], 'nothing picked')
  assert.ok(sky !== null)
  assert.deepEqual(zoneSlayerHere(SLAYER_MOBS, sky, [{ ...pick, target }], NO_CAP), [], 'no bat in the Plane of Sky')
})

test('the zone pack as the join reads it: out-of-era mobs left out; in the Plane of Sky the Sky targets\' items join their mob', () => {
  const bard = SKY.find((q) => q.name === 'Bard Test of Tone')
  assert.ok(bard !== undefined)
  const mask = bard.items[0]
  assert.equal(mask.name, 'Light Woolen Mask')
  const pack = CATALOG.filter((m) => (m.zones ?? []).includes('Plane of Sky')).map((m) => ({ name: m.name, outOfEra: m.name === 'a gorgalask', drops: (m.drops ?? []).map((name) => ({ name })) }))
  // posky.json says "Gorga"; the Sky tab's Targets model files the item under the catalog's Gorgalosk, by mob key
  assert.deepEqual(mask.who, ['Gorga'])
  const sky = new Map([[mobKey('Gorgalosk'), new Map([[mask.name, ['Bard: Bard Test of Tone']]])]])
  const { mobs, skyQuests } = zoneNeedMobs(pack, sky)
  assert.equal(mobs.some((m) => m.name === 'a gorgalask'), false, 'out of era')
  assert.equal(mobs.length, pack.length - 1)
  assert.deepEqual(skyQuests.get(mask.name), ['Bard: Bard Test of Tone'])
  const drops = zoneNeedDrops(mobs, { sky: (item) => skyQuests.get(item) })
  assert.deepEqual(drops.map((d) => [d.item, d.why, d.for, d.mobs]), [[mask.name, 'sky', 'Bard: Bard Test of Tone', ['Gorgalosk']]])
})

const node = (key: string, o: Partial<QuestGraphNode> = {}): QuestGraphNode =>
  ({ key, kind: 'kill', state: 'todo', depth: 0, col: 0, need: 1, have: 0, qs: ['Q'], own: ['Q'], kids: [], kidCounts: [], parents: [], missing: 0, expandable: false, open: false, lines: ['', key, ''], verb: key, ...o }) as QuestGraphNode

function graphOf(nodes: QuestGraphNode[]): QuestGraph {
  const roots = nodes.filter((n) => n.parents.length === 0).map((n) => n.key)
  return { nodes, byKey: new Map(nodes.map((n) => [n.key, n])), roots, questRoots: {}, questRootKeys: {}, maxDepth: 0, sparse: false, sparseQuests: [] } as unknown as QuestGraph
}

test('quest steps: the plan\'s open steps here (This zone\'s rule, NPC home zones too), ready first; done and gates left out', () => {
  const npcs = { 'Shazda Asad': { zones: ['Kerra Island'] } } as unknown as QuestNpcIndex
  const g = graphOf([
    node('hand', { kind: 'hand', npc: 'Shazda Asad', verb: 'Give Kejaar Badge to Shazda Asad', own: ['First Test of Kejaar'], qs: ['First Test of Kejaar'], kids: ['kill'], kidCounts: [1] }),
    node('kill', { zone: 'Kerra Island', verb: 'Kill a kerra lion', own: ['First Test of Kejaar'], qs: ['First Test of Kejaar'], parents: ['hand'], state: 'ready' }),
    node('done', { zone: 'Kerra Island', state: 'done', verb: 'Kill a catfisher' }),
    node('gate', { kind: 'gate', zone: 'Kerra Island' }),
    node('away', { zone: 'Plane of Sky', verb: 'Kill a gorgalask' })
  ])
  const steps = zoneNeedSteps(g, 'Kerra Island', npcs)
  assert.deepEqual(steps.map((s) => [s.verb, s.quest, s.ready]), [
    ['Kill a kerra lion', 'First Test of Kejaar', true],
    ['Give Kejaar Badge to Shazda Asad', 'First Test of Kejaar', false]
  ])
  assert.deepEqual(zoneNeedSteps(null, 'Kerra Island', npcs), [], 'no plan')
})

test('the empty state is one quiet line', () => {
  assert.equal(zoneNeedsCount(EMPTY_ZONE_NEEDS), 0)
  assert.equal(zoneNeedsEmpty('Kerra Island'), 'Nothing your plans need in Kerra Island.')
  assert.equal(zoneNeedsEmpty(undefined), 'Your zone shows here once the log says where you are.')
})

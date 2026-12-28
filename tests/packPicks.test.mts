// tests/packPicks.test.mts — the Cartographer's targeted picks (owner, 2026-12-27: "they want bankers, or they want the monk
// quest npcs only"): one class's quest NPCs, single mobs and quests by name, and that a place nobody knows is said, never made up.

import test from 'node:test'
import assert from 'node:assert/strict'
import { packMarkers, packSources, questScopeCounts, type PackSources } from '../src/renderer/src/features/maps/packMarkers'
import { missingWords, parsePicks, pickPlaces, pickedPages, placesWords, rowsByPage, searchQuests, withPicks, MAX_PICKS, type PackPick, type PickData, type PickPlaces } from '../src/renderer/src/features/maps/packPicks'
import { PACK_PRESETS, presetKinds, presetOf, presetSays } from '../src/renderer/src/features/maps/packPresetList'
import { NO_NARROW, giverNames, gmClasses, type PackNarrow } from '../src/renderer/src/features/maps/packQuests'
import { ALL_ZONES, START_LEVELS, TOWNS, kindsAt } from '../src/shared/packLevels'
import { DEFAULT_KINDS, MARKER_KINDS, type MarkerKind } from '../src/shared/mapMarkers'
import type { MobEntry, QuestEntry } from '../src/shared/types'
import { NPCS, QUESTS, mob } from './communityPackFixture.mjs'

const EXTRA: MobEntry[] = [
  mob('GM Both', { class: 'GM Wizard OR GM Necromancer' }),
  mob('GM Knight', { class: 'GM Shadowknight' }),
  mob('Nowhere', { loc: undefined, drops: ['Sword'] }),
  mob('Roamer', { zones: ['Befallen', 'Crushbone'], drops: ['Sword'] }),
  mob('Twin (Befallen)', { name: 'Twin' }),
  mob('Twin (Crushbone)', { name: 'Twin', zones: ['Crushbone'] })
]
const MORE: QuestEntry[] = [{ name: 'Long Walk', page: 'Long Walk', giver: 'Giver', startZone: 'Befallen', relatedNpcs: ['Twin', 'Nowhere', 'Ghost of Nobody'], classes: ['Monk'] }]
const catalog = [...NPCS.map(([m]) => m), ...EXTRA]
const src: PackSources = packSources({ catalog, voidlings: [], ports: [], quests: [...QUESTS, ...MORE], era: true })
const data: PickData = { catalog, details: {}, npcs: {} }
const names = (kinds: readonly MarkerKind[], narrow: Partial<PackNarrow>): string[] => packMarkers(src, kinds, { narrow: { ...NO_NARROW, ...narrow } }).zones.flatMap((z) => z.markers.map((m) => m.label))
const at = (p: PackPick): PickPlaces => pickPlaces(p, src, rowsByPage(src), data)
const npc = (page: string): PackPick => ({ type: 'npc', page, name: page })
const quest = (page: string): PackPick => ({ type: 'quest', page, name: page })

test('one giver cell can name several NPCs', () => {
  assert.deepEqual(giverNames('Master Niska (Monk), Nihilist Zeegarn (Necromancer)').slice(1), ['Master Niska', 'Nihilist Zeegarn'])
  assert.deepEqual(giverNames('Brother Qwinn'), ['Brother Qwinn'])
  assert.deepEqual(giverNames(undefined), [])
})

test("a class's quest NPCs: only theirs, shared with other classes, or any they can do", () => {
  const monk = (questScope: PackNarrow['questScope']): string[] => names(['quest'], { questClasses: ['MNK'], questScope })
  assert.deepEqual(monk('only'), ['Giver (quest)'])
  assert.deepEqual(monk('shared').sort(), ['Giver (quest)', 'Giving Shop (quest)'])
  assert.deepEqual(monk('open').sort(), ['Giver (quest)', 'Giving Shop (quest)', 'a lost soul (quest)'])
  assert.deepEqual(names(['quest'], { questClasses: ['WIZ'] }), [])
  // every class of the quest is among those picked
  assert.deepEqual(names(['quest'], { questClasses: ['MNK', 'ROG', 'BRD'] }).sort(), ['Giver (quest)', 'Giving Shop (quest)'])
  assert.deepEqual(questScopeCounts(src, ['MNK']), { only: 1, shared: 2, open: 3 })
})

test('a quest NPC of another class is still what else it is', () => {
  assert.ok(names(DEFAULT_KINDS, { questClasses: ['WIZ'] }).includes('Giving Shop'), 'the shop stays, as a shop')
})

test('guildmasters narrow by the class they train', () => {
  assert.deepEqual(names(['guildmaster'], { gmClasses: ['WAR'] }), ['Trainer (GM Warrior)'])
  assert.deepEqual(names(['guildmaster'], { gmClasses: ['SHD'] }), ['GM Knight (GM Shadowknight)'])
  assert.deepEqual(gmClasses(EXTRA[0]).sort(), ['NEC', 'WIZ'])
})

test('a pick is drawn with every kind off, once, and as a pick', () => {
  const picks = pickedPages([at(npc('Bank')), at(quest('Q1'))])
  const { zones, counts } = packMarkers(src, ['pick'], { picks })
  assert.deepEqual(zones.flatMap((z) => z.markers.map((m) => [m.kind, m.label])).sort(), [['pick', 'Bank (Banker)'], ['pick', 'Giver (quest)']])
  assert.equal(counts.pick, 2)
  const all = packMarkers(src, MARKER_KINDS, { picks }).zones.flatMap((z) => z.markers.filter((m) => m.label.startsWith('Bank')))
  assert.deepEqual(all.map((m) => m.kind), ['pick'], 'not a second time as a banker')
  assert.deepEqual(packMarkers(src, ['banker'], { picks }).zones.flatMap((z) => z.markers.map((m) => m.kind)), ['banker'], 'picks off: a banker again')
})

test('a pick with no known place says why, and nothing is drawn for it', () => {
  assert.deepEqual(at(npc('Nowhere')).missing, [{ name: 'Nowhere', why: 'spot' }])
  assert.deepEqual(at(npc('Roamer')).missing, [{ name: 'Roamer', why: 'zones' }])
  assert.deepEqual(at(npc('Never was')).missing, [{ name: 'Never was', why: 'unknown' }])
  assert.deepEqual(packMarkers(src, ['pick'], { picks: pickedPages([at(npc('Nowhere')), at(npc('Roamer'))]) }).zones, [])
  assert.match(placesWords(at(npc('Nowhere'))), /No known place/)
  assert.match(missingWords(at(npc('Roamer')).missing), /Roamer \(found in several zones/)
})

test("a quest adds its NPCs: a shared name is the one in the quest's own zone, an unknown one is named", () => {
  const got = at(quest('Long Walk'))
  assert.deepEqual([...got.pages].sort(), ['Giver', 'Nowhere', 'Twin (Befallen)'])
  assert.equal(got.spots, 2)
  assert.deepEqual(got.zones.map((z) => z.zone), ['befallen'])
  assert.deepEqual(got.missing, [{ name: 'Ghost of Nobody', why: 'unknown' }, { name: 'Nowhere', why: 'spot' }])
})

test('the stored list reads back, drops what is not a pick, and is capped', () => {
  const list = [npc('Bank'), quest('Q1')]
  assert.deepEqual(parsePicks(JSON.stringify([...list, { type: 'boat', page: 'x', name: 'x' }, 5, null, list[0]])), list)
  for (const bad of [null, '', '{', '{"a":1}']) assert.deepEqual(parsePicks(bad), [])
  assert.equal(withPicks(list, Array.from({ length: 300 }, (_, i) => npc(String(i)))).length, MAX_PICKS)
})

test('quests are found by name', () => {
  assert.deepEqual(searchQuests('long walk', MORE, 5).map((q) => q.page), ['Long Walk'])
  assert.deepEqual(searchQuests('  ', MORE, 5), [])
})

test('a starting point is recognised, shows the picks, and a class limit makes it the player\'s own mix', () => {
  for (const p of PACK_PRESETS) {
    const kinds = presetKinds(p)
    assert.ok(kinds.includes('pick'))
    assert.equal(presetOf({ kinds, symbols: true, narrow: NO_NARROW }), p)
    assert.equal(presetOf({ kinds: kinds.filter((k) => k !== 'pick'), symbols: true, narrow: NO_NARROW }), p, 'picks aside')
    assert.equal(presetOf({ kinds, symbols: true, narrow: { ...NO_NARROW, questClasses: ['MNK'] } }), undefined)
  }
  const start = { kinds: DEFAULT_KINDS, levels: START_LEVELS }
  for (const level of [ALL_ZONES, TOWNS, 'qeynos', 'befallen']) {
    const kinds = kindsAt(start, level)
    assert.deepEqual(presetKinds(PACK_PRESETS[0], level), kinds, `Standard is what the app starts with: ${level}`)
    assert.equal(presetOf({ kinds, narrow: NO_NARROW }, level)?.id, 'standard', level)
    assert.equal(/except merchants/.test(presetSays(PACK_PRESETS[0], level)), !kinds.includes('merchant'), `and says so: ${level}`)
  }
})

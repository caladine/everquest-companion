// "Needed from this mob" on the con card (shared/conNeeds.ts, 2026-12-22): the join of a mob's drops with what
// the plans still need, the check main runs on what the app window sends, and the card's words. The mob is the
// committed catalog's own `a fire beetle`, its drops through the one drops fold (`splitMobDrops`).

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CON_NEEDS_FRESH_MS,
  CON_NEEDS_MAX,
  conCardNeeds,
  conNeedDetail,
  conNeedsLine,
  readConCardNeeds,
  withConNeeds,
  type ConCardNeed
} from '../src/shared/conNeeds'
import { mobDropNames, splitMobDrops } from '../src/shared/mobDrops'

interface CatalogMob {
  name: string
  drops?: string[]
}
const catalog = JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/mobs.json', import.meta.url), 'utf8')) as { mobs: CatalogMob[] }
const beetle = catalog.mobs.find((m) => m.name === 'a fire beetle')
assert.ok(beetle !== undefined, 'the catalog holds a fire beetle')
// The con row's knowledge: the wiki table, and one of your own loots off it the page does not list.
const drops = mobDropNames(
  splitMobDrops({ dropsWiki: (beetle.drops ?? []).map((item) => ({ item })), dropsSeen: [{ item: 'Bone Chips', count: 2 }] }, { common: true })
)

test('the beetle drops the four wiki items and your own extra', () => {
  assert.deepEqual(drops, ['Fire Beetle Eye', 'Fire Beetle Leg', 'Fire Beetle Carapace', "Cat's Eye Agate", 'Bone Chips'])
})

test('only drops a plan still needs: a plan short of the item, Sky, the wish list; plan order', () => {
  const needs = conCardNeeds(drops, {
    quest: (item) =>
      item === 'Fire Beetle Eye'
        ? { need: 4, have: 1, quests: ['Kerran Fire Beetle Eyes', 'Bug Collection'] }
        : item === 'Fire Beetle Leg'
          ? { need: 2, have: 2, quests: ['Bat Fur and Beetle Legs'] } // held in full: not needed
          : undefined,
    sky: (item) => (item === 'Bone Chips' ? ['Necromancer: Bones'] : undefined),
    wish: (item) => item === "Cat's Eye Agate"
  })
  assert.deepEqual(needs, [
    { item: 'Fire Beetle Eye', why: 'quest', have: 1, need: 4, for: 'Kerran Fire Beetle Eyes', more: 1 },
    { item: 'Bone Chips', why: 'sky', for: 'Necromancer: Bones' },
    { item: "Cat's Eye Agate", why: 'wish' }
  ])
  assert.equal(conNeedsLine(needs), 'Needed: Fire Beetle Eye (quest) +2 more')
  assert.deepEqual(needs.map(conNeedDetail), [
    'Fire Beetle Eye · 1 of 4 · for Kerran Fire Beetle Eyes and 1 more',
    'Bone Chips · for Necromancer: Bones (Sky)',
    "Cat's Eye Agate · wish list"
  ])
})

test('an epic keep list need is worded as the epic', () => {
  const needs = conCardNeeds(['Fire Beetle Eye'], { quest: () => ({ need: 1, have: 0, quests: ['Shaman Epic Quest'], from: 'epic' }) })
  assert.equal(conNeedsLine(needs), 'Needed: Fire Beetle Eye (epic)')
  assert.equal(conNeedDetail(needs[0]), 'Fire Beetle Eye · 0 of 1 · for Shaman Epic Quest (epic)')
})

test('nothing needed: no line, and a drop named twice is asked once', () => {
  let asked = 0
  assert.deepEqual(conCardNeeds(['Bone Chips', 'bone chips'], { wish: () => (asked++, false) }), [])
  assert.equal(asked, 1)
  assert.equal(conNeedsLine([]), '')
})

test('what the app window sends is checked: bad rows dropped, strings and the list capped', () => {
  assert.equal(readConCardNeeds(null), null)
  assert.equal(readConCardNeeds({ id: '', needs: [] }), null)
  assert.equal(readConCardNeeds({ id: 'x', needs: 'no' }), null)
  const long = 'x'.repeat(500)
  const msg = readConCardNeeds({
    id: 'fire beetle',
    needs: [
      { item: long, why: 'wish' },
      { item: 'Eye', why: 'loot' },
      { item: 'Leg', why: 'quest', have: 1, need: -3, for: 'Q', more: 2 },
      ...Array.from({ length: 30 }, (_, i) => ({ item: `I${String(i)}`, why: 'sky' }))
    ]
  })
  assert.ok(msg !== null)
  assert.equal(msg.needs[0].item.length, 120)
  assert.deepEqual(msg.needs[1], { item: 'Leg', why: 'quest', for: 'Q', more: 2 })
  assert.ok(msg.needs.length <= CON_NEEDS_MAX)
})

test('the answer joins its own card only, and only while fresh; an empty answer clears the line', () => {
  const needs: ConCardNeed[] = [{ item: 'Eye', why: 'wish' }]
  const stored = { msg: { id: 'a fire beetle', needs }, at: 1000 }
  assert.deepEqual(withConNeeds({ id: 'a fire beetle' }, stored, 2000), { id: 'a fire beetle', needs })
  assert.deepEqual(withConNeeds({ id: 'a bat' }, stored, 2000), { id: 'a bat' })
  assert.deepEqual(withConNeeds({ id: 'a fire beetle' }, stored, 1000 + CON_NEEDS_FRESH_MS + 1), { id: 'a fire beetle' })
  assert.deepEqual(withConNeeds({ id: 'a fire beetle', needs }, { msg: { id: 'a fire beetle', needs: [] }, at: 1000 }, 2000), { id: 'a fire beetle' })
})

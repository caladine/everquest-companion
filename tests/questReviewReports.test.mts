// WHAT PLAYERS REPORTED, STILL IN THE SHIPPED QUESTS. A wiki rewrite replaces a page's reading (scripts/sources/quest-review/),
// and with it any report that lived only in that reading: Malkil's Shaman Epic names were built on 2026-12-20 and gone on
// 2026-12-25 with nobody told. Each test here is one report in the player's own words, read on the shipped data; the last one
// fails when a reading rests on a player's report that has no test here. `quest-review.sh finish` runs this file after every
// wiki refresh. A step is found by who, what kind and which item, never by its id or its place on the page. Red after a
// refresh: put the fact back (the observations store, scripts/sources/quest-observations/, is where a page edit cannot reach
// it); drop a test only on the owner's word.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { questTakesLines } from '../src/shared/quests/questWaitTime'
import { drawnGraph } from './e2e/questPick.mts'

const REVIEWS = join(fileURLToPath(new URL('..', import.meta.url)), 'scripts/sources/quest-review')
const SHAMAN = 'Shaman Epic Quest'
const MAGICIAN = 'Magician Epic Quest'
const BOOKS = ['Historic Article', "Head Housekeeper's Log", 'Crusades of the High Scale']

const SHIPPED = questDetailsJson as unknown as Record<string, { warns?: string[] }>

const reported = new Set<string>()
/** One report: the page, who said what, and what the drawn quest must still show. */
function report(page: string, words: string, holds: (g: QuestGraph) => void): void {
  reported.add(page)
  test(`${page}: ${words}`, () => {
    holds(drawnGraph(page, { optional: true }))
  })
}

const same = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase()
const takes = (n: QuestGraphNode, item: string): boolean => (n.gives ?? []).some((x) => same(x.item, item))
/** The one kind of step asked for, by what it is about. */
function stepOf(g: QuestGraph, what: string, is: (n: QuestGraphNode) => boolean): QuestGraphNode {
  const n = g.nodes.find(is)
  assert.ok(n, `a step: ${what}`)
  return n
}
/** Every word the step's panel shows of the page and of the players' notes. */
const wordsOf = (n: QuestGraphNode): string => [n.text, n.note, ...(n.observed ?? []).map((o) => o.note)].join(' ')
/** The keys of every step that comes before this one. */
function under(g: QuestGraph, n: QuestGraphNode): Set<string> {
  const seen = new Set<string>()
  const walk = (key: string): void => {
    if (seen.has(key)) return
    seen.add(key)
    for (const k of g.byKey.get(key)?.kids ?? []) walk(k)
  }
  n.kids.forEach(walk)
  return seen
}

// Malkil, 2026-12-20
report(SHAMAN, '"after turning in the Black Dire Pelt to the Spirit Sentinel, the player must \'/say I will find how it all began.\' to get the Ancient Journal"', (g) => {
  const pelt = stepOf(g, 'the Black Dire Pelt to the Spirit Sentinel', (n) => n.npc === 'Spirit Sentinel' && takes(n, 'Black Dire Pelt'))
  assert.match(wordsOf(pelt), /I will find how it all began/)
  assert.match(wordsOf(pelt), /Ancient Journal/)
})

report(SHAMAN, 'Report Information 1 - 6 are combined in it (the Ancient Journal)', (g) => {
  const combine = stepOf(g, 'the six pages combined', (n) => n.kind === 'combine' && n.kids.some((k) => same(g.byKey.get(k)?.item, "Student's Log")))
  assert.match(wordsOf(combine), /Ancient Journal/)
  assert.match(wordsOf(combine), /Report Information 1\b.*\b6/)
})

report(SHAMAN, '"kill Lord Ghiosk and loot three books, Historic Article, Head Housekeeper\'s Log, and Crusades of the High Scale"', (g) => {
  for (const book of BOOKS) {
    const n = stepOf(g, book, (x) => same(x.item, book))
    assert.deepEqual([n.npc, n.kind], ['Lord Ghiosk', 'kill'], book)
    assert.match(wordsOf(n), /Kill Lord Ghiosk/, book)
  }
})

report(SHAMAN, '"These are then turned into the second Spirit Sentinel, located in the lake"', (g) => {
  const n = stepOf(g, 'the three books handed in', (x) => BOOKS.every((b) => takes(x, b)))
  assert.equal(n.npc, 'Spirit Sentinel')
  assert.match(wordsOf(n), /lake|pond/i)
})

report(SHAMAN, '"the \'Talk to Bondl Felligan / You can buy booze\' step is immediately followed by the \'Talk to a greater spirit / Opaque Gem\' step"', (g) => {
  const bondl = stepOf(g, "Bondl's talk", (n) => n.kind === 'talk' && n.npc === 'Bondl Felligan')
  const gem = stepOf(g, 'the Opaque Gem', (n) => same(n.item, 'Opaque Gem') && n.kind === 'talk')
  assert.ok(gem.kids.includes(bondl.key))
})

report(SHAMAN, 'the Test of Patience talks with Dillon, Froham and Abe "are optional"', () => {
  const g = drawnGraph(SHAMAN)
  assert.deepEqual(g.nodes.filter((n) => n.npc === 'Dillon the Drowned' || n.npc === 'Froham the Forgotten').map((n) => n.key), [], 'not asked')
})

report(SHAMAN, '"requires the Shaman class to be in the player character\'s loadout in order to turn in any quest items. Kills and looted items can still be done by any loadout"', (g) => {
  // over the steps, in the page's words
  assert.match((SHIPPED[SHAMAN].warns ?? []).join(' '), /must have Shaman in your class build/)
  // and on the first hand-in, which no page edit reaches
  const first = stepOf(g, 'the Tiny Gem, the first hand-in', (n) => n.kind === 'hand' && takes(n, 'Tiny Gem'))
  assert.match(wordsOf(first), /needs Shaman in your loadout.*Kills and looting do not/)
})

// Malkil, 2026-12-05
const VIRA = [['Shovel of Ponz', 'Shovel Of Ponz Quest'], ['Broom of Trilon', 'Broom Of Trilon Quest']]
report(MAGICIAN, '"Both Quest for Broom of Trilon and Quest for Shovel of Ponz should include a link to the sub quests"', (g) => {
  for (const [item, quest] of VIRA) {
    // the step that gets the item: the quest's own box, or a written-out step that carries its link
    const n = stepOf(g, item, (x) => same(x.item, item))
    assert.ok(n.quest === quest || n.folds?.includes(quest), `${item} links ${quest}`)
  }
})

report(MAGICIAN, '"For these two sub quests the \'Talk to Vira\' steps are optional"', (g) => {
  const talk = stepOf(g, 'the talk to Vira', (n) => n.kind === 'talk' && n.npc === 'Vira')
  assert.equal(talk.optional, true)
  assert.deepEqual([...(talk.starts ?? [])].sort(), VIRA.map(([, quest]) => quest).sort(), 'it starts both')
  assert.ok(!drawnGraph(MAGICIAN).nodes.some((n) => n.kind === 'talk' && n.npc === 'Vira'), 'not asked')
})

// the owner, 2026-12-08, his own log: 58 min 47 s
report(SHAMAN, '"we need it to say ! WARNING: Step will take 1 hour, or something"', (g) => {
  const wait = stepOf(g, 'the wait on the sea floor', (n) => n.waitRun !== undefined)
  assert.equal(wait.npc, 'Srafen the Soaked')
  assert.ok(wait.waitRun)
  assert.equal(questTakesLines(wait.waitRun, []).warn, 'WARNING: This step takes about 1 hour')
  // "and we can measure it all": from the gem handed to Ooglyn to the end of the wait
  const ends = wait.waitRun.steps.map((id) => g.nodes.find((n) => n.step?.id === id))
  assert.deepEqual([ends[0]?.npc, ends.at(-1)?.item], ['Ooglyn', 'Small Gem'])
})

// Malkil, 2026-12-22
report('Rogue Epic Quest', 'the Jagged Diamond Dagger and the Cazic Quill are "not guaranteed", so the drop is the alternative to collecting the weapons and the robes', () => {
  const g = drawnGraph('Rogue Epic Quest')
  for (const item of ['Jagged Diamond Dagger', 'Cazic Quill']) {
    const n = stepOf(g, item, (x) => same(x.item, item))
    assert.deepEqual([n.kind, n.npc], ['hand', 'Vilnius the Small'], item)
  }
})

report('Beastlord Epic Quest', '"Every scout gives back the quest seal. The wrapped totems are combined in the Carved Wooden Chest container. The resulting item is then handed in."', (g) => {
  const box = stepOf(g, 'the totems combined', (n) => n.kind === 'combine' && n.kids.some((k) => same(g.byKey.get(k)?.item, 'Carved Wooden Chest')))
  const totems = box.kids.filter((k) => /^wrapped .* totem$/i.test(g.byKey.get(k)?.item ?? ''))
  assert.equal(totems.length, 6)
  assert.ok(box.item)
  const hand = stepOf(g, 'its result handed in', (n) => n.kind === 'hand' && takes(n, box.item ?? ''))
  assert.equal(hand.npc, 'Elder Animist Dumu')
  // the one seal goes round: some scout's hand-in of it waits on five others
  const seals = g.nodes.filter((n) => /^Scout /.test(n.npc ?? '') && takes(n, 'Official Seal of the Khati Sha'))
  assert.equal(seals.length, 6)
})

// Malkil, 2026-12-23
report('Claw of the Spiritual Elder Quest', '"the steps in this image take place before handing the Noodles and Legion Lager to Welgaz (Welgaz is the real name of an injured traveler)"', (g) => {
  const hand = stepOf(g, 'the Noodles handed in', (n) => takes(n, 'Noodles') && takes(n, 'Legion Lager'))
  const talks = g.nodes.filter((n) => n.kind === 'talk' && n.npc === hand.npc)
  assert.ok(talks.length > 0, 'his talks and his hand-in are under one name')
  assert.ok(talks.every((n) => under(g, hand).has(n.key)), 'the talks come first')
})

test('every reading that rests on a player\'s report has its report above', () => {
  const missing = readdirSync(REVIEWS)
    .filter((f) => /^\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(REVIEWS, f), 'utf8')) as { page: string; note?: string })
    .filter((r) => /player report(,| from| via)|reported by the player|Malkil/i.test(r.note ?? '') && !reported.has(r.page))
  assert.deepEqual(missing.map((r) => r.page), [])
})

// The Cleanup page's own parts beside its judge (fork #59): which items are collection pieces and whether the book has
// them, what the settings offer, the words and the order of a row, and the work done a slice at a time.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanupOf, worldOf, type Hold, type Player } from './cleanupWorld.mts'
import { cleanupOffers } from '../src/shared/cleanup/offers'
import { pieceBook, type BookSigns } from '../src/shared/cleanup/pieceBook'
import { cleanupSteps, type CleanRow } from '../src/shared/cleanup/rows'
import { actWords, searchRows, sortClean } from '../src/shared/cleanup/view'
import type { CollectionCatalogue } from '../src/shared/collections/catalogue'
import { ownershipKey } from '../src/shared/planner/ownership'
import { finish, runFor } from '../src/shared/steps'

const P: Player = { noSheets: true }
const rowsOf = (holds: readonly Hold[], p: Player = P): readonly CleanRow[] => cleanupOf(holds, p).rows

const item = (itemId: number, name: string, pageId = 1): CollectionCatalogue['items'][number] => ({ itemId, name, pageId }) as CollectionCatalogue['items'][number]
const BOOK = {
  books: [{ id: 1, title: 'Classic' }],
  chapters: [{ id: 1, bookId: 1, title: 'Armor' }],
  pages: [{ id: 1, chapterId: 1, title: 'Indicolite Armor' }],
  items: [item(1, 'Indicolite Boots'), item(2, 'Indicolite Gauntlets'), item(3, 'Indicolite Greaves')]
} as unknown as CollectionCatalogue
const signs = (s: Partial<BookSigns>): BookSigns => ({ collected: [], pageDone: new Map(), filed: new Map(), ...s })

test('a piece is in the book, maybe, or not, whatever +N the item is', () => {
  const of = (s: Partial<BookSigns>, name = 'Indicolite Boots +3') => pieceBook(BOOK, signs(s))(name)
  assert.deepEqual(of({}), { page: 'Indicolite Armor', book: 'Classic', inBook: 'no' })
  assert.equal(of({ collected: [{ itemId: 1, name: 'Indicolite Boots', pageId: 1, pageTitle: 'Indicolite Armor', tier: 7 }] })?.inBook, 'yes')
  assert.equal(of({ collected: [{ itemId: 1, name: 'Indicolite Boots', pageId: 1, pageTitle: 'Indicolite Armor', tier: 7 }] })?.tier, 7)
  // its page was finished once, or the log filed one, and the export still names a copy
  assert.equal(of({ pageDone: new Map([[1, true]]) })?.inBook, 'maybe')
  assert.equal(of({ filed: new Map([[ownershipKey('Indicolite Boots'), 5]]) })?.inBook, 'maybe')
  assert.equal(of({}, 'Unicorn Meat'), undefined)
})

test('the settings offer only what the held items have, an unknown tradeskill first', () => {
  const holds: Hold[] = [{ name: 'Unicorn Meat' }, { name: 'Spider Silk', count: 11 }, { name: 'Spider Silk', lane: 'bank' }, { name: 'Efreeti Statuette' }]
  const p: Player = { ...P, skills: { Baking: 163 } }
  const world = worldOf(holds, p)
  const o = cleanupOffers(rowsOf(holds, p), world, (t) => (t === 'Baking' ? 163 : undefined))
  assert.equal(o.skills.at(-1)?.skill, 'Baking')
  assert.equal(o.skills.at(-1)?.log, 163)
  // two stacks of one item are one item
  assert.equal(o.skills.find((s) => s.skill === 'Tailoring')?.count, 1)
  assert.ok([...o.zones.values()].includes('Plane of Sky'), [...o.zones.values()].join(', '))
  assert.equal(o.skills.some((s) => s.skill === 'Brewing'), false)
})

test('a row in words: what to do with its price, one level each, and sorted by a pressed header', () => {
  const rows = rowsOf([{ name: "Klandicar's Talisman +5", lane: 'worn' }, { name: "Klandicar's Talisman" }, { name: "Klandicar's Talisman", lane: 'bank' }, { name: 'Unicorn Meat' }])
  const up = rows.find((r) => r.act === 'upgrade')
  assert.equal(up?.levels, '+5 +0 x2')
  assert.equal(up?.why, '2 spares for your +5')
  const sell = { act: 'sell', price: 7000, count: 2 } as CleanRow
  assert.equal(actWords(sell), 'Sell 14p')
  assert.equal(actWords({ ...sell, act: 'either' }), 'Sell or destroy')
  const names = (dir: 'asc' | 'desc'): string[] => sortClean(rows, { key: 'name', dir }).map((r) => r.name)
  assert.deepEqual(names('desc'), [...names('asc')].reverse())
  assert.equal(sortClean(rows, null), rows)
})

test('the search lists what is held first, and never an item twice', () => {
  const c = cleanupOf([{ name: 'Spider Silk' }, { name: 'Twice-Woven Silk', lane: 'bank' }], P)
  const found = searchRows(c.rows, 'silk', [c.ask('Spider Silk'), c.ask('Silk Cord')])
  assert.deepEqual(found.map((r) => [r.name, r.held]), [['Spider Silk', true], ['Twice-Woven Silk', true], ['Silk Cord', false]])
})

test('the judge stops for breath, and comes to the same answer a slice at a time', () => {
  const holds: Hold[] = [{ name: "Klandicar's Talisman", lane: 'worn' }, { name: 'Black Iron Medallion' }, { name: 'Unicorn Meat' }, { name: 'Efreeti Statuette' }]
  const say = (rows: readonly CleanRow[]): string[] => rows.map((r) => `${r.name} ${r.group} ${r.why}`)
  const steps = cleanupSteps(worldOf(holds, P))
  let clock = 0
  let slices = 0
  let done = runFor(steps, 1, () => clock++)
  for (; done === null; slices++) done = runFor(steps, 1, () => clock++)
  assert.ok(slices > 1, String(slices))
  assert.deepEqual(say(done.value.rows), say(finish(cleanupSteps(worldOf(holds, P))).rows))
})

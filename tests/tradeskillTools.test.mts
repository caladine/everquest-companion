// Which materials a combine gives back (fork #60: "items like a file that are returned each combine
// are calculating as an each needed"): the rule, and every count that reads it, on the committed data.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json' with { type: 'json' }
import guidesJson from '../src/main/data/tradeskillGuides.json' with { type: 'json' }
import { buildItemDbIndex, type ItemDbFile } from '../src/main/itemsDb'
import { buildTradeskillBook, wikiItemName } from '../src/main/tradeskillBook'
import type { TradeskillGuidesFile } from '../src/shared/guideData'
import { TRADESKILL_BOOK_VERSION, indexBook, type BookIndex, type BookRecipe } from '../src/shared/tradeskillBook'
import { EMPTY_GUIDES, NO_GUIDES, guideMaterialsFor, guidePayload, indexGuides, type GuideIndex } from '../src/shared/tradeskillGuide'
import { indexCrafting } from '../src/shared/tradeskillHistory'
import { expandMaterials, onHand } from '../src/shared/tradeskillMaterials'
import { moneyBook } from '../src/shared/tradeskillMoney'
import { planTree } from '../src/shared/tradeskillPlan'
import { gatherFor, gatherHeld } from '../src/shared/tradeskillPlanGather'
import { returnedOnSuccess, withReturnedTools } from '../src/shared/tradeskillTools'
import { bought, fixtureSnap, ing, recipe } from './tradeskillFixtures.mts'

const NO_CRAFT = indexCrafting(null)
const none = (): null => null
const holds = (held: Record<string, number>) => (key: string): number => held[key] ?? 0

let made: { index: BookIndex; guides: GuideIndex } | null = null
function committed(): { index: BookIndex; guides: GuideIndex } {
  if (made !== null) return made
  const items = buildItemDbIndex(itemsJson as unknown as ItemDbFile)
  const guides = guidePayload(guidesJson as unknown as TradeskillGuidesFile, wikiItemName(items))
  const book = withReturnedTools(buildTradeskillBook(items, new Map()), guides)
  made = { index: indexBook(book), guides: indexGuides(book.guides) }
  return made
}

const TOOL_BACK = ['Crafted', 'Returned on Failure', 'Returned on Success']

function bookOf(recipes: BookRecipe[]): BookIndex {
  return indexBook(withReturnedTools({ version: TRADESKILL_BOOK_VERSION, recipes, materials: {} }, EMPTY_GUIDES))
}

test('COMMITTED DATA: 1,000 Mithril Champion Arrows take one File and one File Mold', () => {
  const { index, guides } = committed()
  const arrows = index.byItem.get('mithril champion arrows')?.[0]
  assert.ok(arrows)
  const list = expandMaterials({ index, guides, craft: NO_CRAFT, have: none }, arrows, 1000)
  const need = Object.fromEntries(list.lines.map((l) => [l.name, l.need]))
  assert.deepEqual([need.File, need['File Mold'], need['Mithril Working Knife']], [1, 1, 1])
  assert.equal(need['Small Groove Nocks'], 1000, 'what a combine uses up is still counted per combine')

  // The planner stops at 999.
  const gather = gatherFor(planTree({ index, guides }, arrows), { count: 999, have: none, price: none })
  const all = Object.fromEntries([...gather.leaves, ...gather.made].map((l) => [l.node.name, l.need]))
  assert.deepEqual([all.File, all['File Mold'], all['Mithril Working Knife']], [1, 1, 1])
  assert.equal(all['Small Groove Nocks'], 999)
})

test('COMMITTED DATA: a tool is a tool in every recipe of its tradeskill, and a part in another', () => {
  const { index } = committed()
  const back = (item: string, material: string): boolean[] =>
    (index.byItem.get(item) ?? []).flatMap((r) => r.ingredients.filter((i) => i.key === material).map(returnedOnSuccess))
  assert.deepEqual(back('mithril arrow heads', 'file'), [true])
  assert.deepEqual(back('jumjum cake', 'cake round'), [true])
  assert.deepEqual(back('filleted bear', 'filleting knife'), [true], 'only a guide marks it')
  // Built into the thing made.
  assert.deepEqual([back('compass', 'pie tin'), back('compass', 'skewers'), back('smoker', 'skewers')], [[false], [false], [false]])
  // The line's own word wins: "Not Returned on Success", and a line that names failure alone.
  assert.deepEqual([back('chronium plate', 'forging hammer'), back('frost bunny stew', 'pot')], [[false], [false]])
  // The wiki's other wordings.
  assert.deepEqual([back('rat kabobs', 'skewers'), back('velium boning', 'file')], [[true], [true]])
})

test('a guide list without the mark still reads the tool as one', () => {
  const payload = {
    ...EMPTY_GUIDES,
    recipes: { Blacksmithing: { recipes: [{ item: 'Rings', notes: [], materials: [{ name: 'File' }, { name: 'Ore' }] }] } }
  } as unknown as typeof EMPTY_GUIDES
  const rings = recipe('Rings', { tradeskill: 'Blacksmithing' })
  const book = withReturnedTools({ recipes: [rings, recipe('Boning', { tradeskill: 'Blacksmithing', ingredients: [ing('File', 1, TOOL_BACK)] })] }, payload)
  assert.deepEqual(guideMaterialsFor(indexGuides(book.guides), rings).map((l) => [l.name, l.returned]), [['File', true], ['Ore', false]])
})

test('one made tool serves every recipe of a plan, whichever level uses it, and what makes it is needed once', () => {
  const index = bookOf([
    recipe('Mail', { ingredients: [ing('File', 1, TOOL_BACK), ing('Rings', 2), ing('Boning')] }),
    recipe('Rings', { ingredients: [ing('File'), ing('Ore')] }),
    recipe('Boning', { ingredients: [ing('Ore'), ing('File')] }),
    recipe('File', { ingredients: [ing('File Mold'), ing('Water Flask')] })
  ])
  const mail = index.byItem.get('mail')?.[0]
  assert.ok(mail)
  const want = { File: 1, 'File Mold': 1, 'Water Flask': 1, Rings: 20, Boning: 10, Ore: 30 }

  const list = expandMaterials({ index, guides: NO_GUIDES, craft: NO_CRAFT, have: none }, mail, 10)
  assert.deepEqual(Object.fromEntries(list.lines.map((l) => [l.name, l.need])), want)

  const tree = planTree({ index, guides: NO_GUIDES }, mail)
  const gather = gatherFor(tree, { count: 10, have: none, price: none })
  assert.deepEqual(Object.fromEntries([...gather.leaves, ...gather.made].map((l) => [l.node.name, l.need])), want)
  assert.equal(gather.made.find((m) => m.node.name === 'File')?.toMake, 1)

  // One held File and the ore: nothing to make a File from is asked for.
  const held = holds({ file: 1, ore: 30 })
  assert.equal(gatherHeld(gatherFor(tree, { count: 10, have: (n) => held(n.key), price: none })), true)
  const rings = index.byItem.get('rings')?.[0]
  assert.ok(rings)
  assert.equal(onHand({ index, guides: NO_GUIDES, have: held }, rings)?.ready, 30)
})

test('an unmarked tool is left out of the cost of a combine', () => {
  const rings = recipe('Rings', { ingredients: [ing('File'), ing('Ore')] })
  const index = bookOf([rings, recipe('Boning', { ingredients: [ing('File', 1, TOOL_BACK)] })])
  const craft = indexCrafting({ ...fixtureSnap(), bought: [bought('Ore', 1, 100, 'Amber'), bought('File', 1, 9000, 'Amber')] })
  const marked = index.byItem.get('rings')?.[0]
  assert.ok(marked)
  const money = moneyBook(craft, index).of(marked)
  assert.deepEqual([money.perCombine, money.returned], [100, ['File']])
})

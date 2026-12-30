// A material that is a KIND of item ("Egg of any kind", "Skin": src/shared/tradeskillKinds.ts): it is no item,
// so it has no link, price or merchant; its held count is its listed items' together, unknown when none is listed.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json' with { type: 'json' }
import { buildItemDbIndex, type ItemDbFile } from '../src/main/itemsDb'
import { cleanupFactsOf } from '../src/main/itemCleanupFacts'
import { itemRowFacts } from '../src/main/itemRowFacts'
import { buildTradeskillBook } from '../src/main/tradeskillBook'
import { indexBook, recipeForItem, recipeLadder, skillRecipes, type BookRecipe } from '../src/shared/tradeskillBook'
import { kindHeld } from '../src/shared/tradeskillKinds'
import { onHand } from '../src/shared/tradeskillMaterials'
import { noCostText } from '../src/shared/tradeskillMoney'
import { planTree } from '../src/shared/tradeskillPlan'
import { gatherFor, gatherTotalText, planHave, planPrice } from '../src/shared/tradeskillPlanGather'
import { HAVE_UNKNOWN_TEXT, haveUnknownText, shoppingCopyText, shoppingList } from '../src/shared/tradeskillShopping'
import { craftChain } from '../src/shared/cleanup/craftChain'
import { buildRoute } from '../src/shared/tradeskillRoute'
import { craftedWithoutRecipe } from '../src/shared/tradeskillWiki'
import { ing, recipe, SEP_12 } from './tradeskillFixtures.mts'
import { ownerFacts, ownerHeld, ownerIndex, ownerShopping } from './tradeskillRouteFixtures.mts'

const VIAL = recipe('Vial', {
  tradeskill: 'Pottery',
  trivial: 148,
  ingredients: [
    { name: 'Skin (any of several)', key: 'any:skin', qty: 1, sources: ['Crafted', 'Dropped'], members: [{ name: 'Puma Skin', key: 'puma skin' }, { name: 'Tiger Skin', key: 'tiger skin' }] },
    ing('Ruby')
  ]
})
const NOODLES = recipe('Noodles', { tradeskill: 'Baking', trivial: 31, ingredients: [ing('Ruby'), { name: 'Egg of any kind', key: 'any:egg of any kind', qty: 1, members: [] }] })
const facts = (held: Record<string, number>) => ownerShopping({ index: ownerIndex([VIAL, NOODLES]), held: ownerHeld(held) })

test('held: the listed items together; unknown when none is listed or one is unknown', () => {
  const members = [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }]
  assert.equal(kindHeld(members, (key) => (key === 'a' ? 2 : 3)), 5)
  assert.equal(kindHeld(members, (key) => (key === 'a' ? 2 : null)), null)
  assert.equal(kindHeld([], () => 9), null)
  const f = facts({ 'Puma Skin': 2, 'Tiger Skin': 1 })
  assert.equal(onHand(f, VIAL)?.ready, 3)
  assert.equal(onHand(f, NOODLES), null, 'no count is claimed when nothing says which eggs count')
})

test('the shopping list: counted against the listed items, no price or merchant, and it says which items work', () => {
  const list = shoppingList(facts({ 'Puma Skin': 2, 'Tiger Skin': 1 }), VIAL, 5)
  const [skin] = list.lines
  assert.deepEqual([skin.need, skin.have, skin.short, skin.linked, skin.unit, skin.where.kind], [5, 3, 2, false, null, 'anyOf'])
  assert.equal(list.total, null)
  const text = shoppingCopyText(list)
  assert.match(text, /Skin \(any of several\): need 5, have 3, buy 2\. Any of: Puma Skin, Tiger Skin\./)
  assert.match(text, /No total: Skin \(any of several\) has no one price\./)
})

test('a blank Have is blamed on the missing dump only when the dump would fill it', () => {
  const eggs = shoppingList(facts({}), NOODLES, 1)
  assert.equal(haveUnknownText(eggs), 'The Have of Egg of any kind is not known. The wiki does not say which items count.')
  const noDump = shoppingList(ownerShopping({ index: ownerIndex([VIAL]), held: null }), VIAL, 1)
  assert.equal(haveUnknownText(noDump), HAVE_UNKNOWN_TEXT)
})

test('the cost and the plan say a kind has no one price, never that the log shows no purchase of it', () => {
  const f = facts({ 'Puma Skin': 1 })
  const { craft } = f
  assert.equal(noCostText(f.money.of(VIAL)), 'No cost stated: Skin (any of several) has no one price.')
  const tree = planTree({ index: f.index, guides: f.guides }, VIAL)
  assert.deepEqual([tree.materials[0].linked, tree.materials[0].made], [false, null])
  const gather = gatherFor(tree, { count: 3, have: planHave({ index: ownerHeld({ 'Puma Skin': 1, Ruby: 0 }), dumpedAt: SEP_12 }, craft), price: planPrice(craft) })
  assert.deepEqual(gather.leaves.map((l) => [l.have, l.toGet])[0], [1, 2])
  assert.equal(gatherTotalText(gather), 'No total: Skin (any of several) has no one price.')
})

test('COMMITTED DATA: a kind matches no item in the book, and its recipe is found by an item that works', () => {
  const index = indexBook(buildTradeskillBook(buildItemDbIndex(itemsJson as unknown as ItemDbFile), new Map()))
  const vial = [...index.byId.values()].find((r) => r.item === 'Unfired Poison Vial') as BookRecipe
  const skin = vial.ingredients.find((i) => i.members !== undefined)
  assert.equal(skin?.name, 'Skin (any of several)')
  assert.ok((skin?.members ?? []).length > 1)
  assert.equal(index.byItem.has(skin?.key ?? ''), false)
  assert.equal(index.materials.has(skin?.key ?? ''), false)
  const found = recipeLadder(skillRecipes(index, 'Pottery'), { level: 0, query: 'zombie skin', hideTrivial: false })
  assert.ok(found.lines.some((l) => l.kind === 'recipe' && l.recipe.id === vial.id))
  assert.ok(recipeForItem(index, 'Pottery', 'Zombie Skin'))
})

test('a kind the page calls Crafted is no gap in the data: no one recipe could make it', () => {
  assert.equal(craftedWithoutRecipe(ownerIndex([VIAL]), VIAL.ingredients[0]), false)
})

test('the held-only route: a skin counted toward "Skin" is taken off that skin, for a recipe that names it and for another kind that lists it', () => {
  const puma = { name: 'Puma Skin', key: 'puma skin' }
  const tiger = { name: 'Tiger Skin', key: 'tiger skin' }
  const pot = (name: string, trivial: number, ingredient: BookRecipe['ingredients'][number]): BookRecipe => recipe(name, { tradeskill: 'Pottery', trivial, ingredients: [ingredient] })
  const skin = (members: (typeof puma)[]): BookRecipe['ingredients'][number] => ({ name: 'Skin (any of several)', key: 'any:skin', qty: 1, members })
  const steps = (held: Record<string, number>, ...recipes: BookRecipe[]): string[] =>
    buildRoute(ownerFacts({ index: ownerIndex(recipes), held: ownerHeld(held) }), { tradeskill: 'Pottery', level: 0, goal: 'cheapest', heldOnly: true })
      .groups.flatMap((g) => g.steps)
      .map((s) => `${s.name}: ${s.handText}`)
  // The vial takes both Puma Skins, so nothing is left for the recipe that names one.
  assert.deepEqual(steps({ 'Puma Skin': 2 }, pot('Any Vial', 10, skin([puma, tiger])), pot('Puma Cup', 20, ing('Puma Skin'))), ['Any Vial: Your held materials cover 2 combines.'])
  // The other way round: the cup took them, so the vial has the Tiger Skin alone.
  assert.deepEqual(steps({ 'Puma Skin': 2, 'Tiger Skin': 1 }, pot('Puma Cup', 10, ing('Puma Skin')), pot('Any Vial', 20, skin([puma, tiger]))), [
    'Puma Cup: Your held materials cover 2 combines.',
    'Any Vial: Your held materials cover 1 combine, after what the steps above use.'
  ])
  // Two recipes whose pages list different skins for the same word do not share a count.
  assert.deepEqual(steps({ 'Tiger Skin': 3 }, pot('Puma Vial', 10, skin([puma])), pot('Any Vial', 20, skin([puma, tiger]))), ['Any Vial: Your held materials cover 3 combines.'])
})

test('COMMITTED DATA: an item that works for a kind counts as used by the recipe, on the item rows and in the cleanup chain', () => {
  const index = indexBook(buildTradeskillBook(buildItemDbIndex(itemsJson as unknown as ItemDbFile), new Map()))
  const chain = craftChain(index)
  const uses = [...index.byId.values()].flatMap((r) => r.ingredients.flatMap((i) => (i.members ?? []).map((m) => ({ recipe: r, item: m.name }))))
  assert.ok(uses.length > 0)
  const facts = itemRowFacts(uses.map((u) => u.item))
  for (const { recipe: r, item } of uses) {
    assert.ok(facts[item]?.recipes.includes(r.item), `${item}: ${r.item}`)
    assert.ok(chain.of(item).direct.has(r.item.toLowerCase()), `${item} in the chain of ${r.item}`)
  }
})

test('COMMITTED DATA: cleanup reads an item that works for a kind as one with a use, for a name like it', () => {
  // Giant Polar Bear Skin's one use is the Unfired Poison Vial's skin.
  assert.equal(cleanupFactsOf('Giant Polar Hide', { name: 'Giant Polar Hide', page: 'Giant Polar Hide' } as Parameters<typeof cleanupFactsOf>[1], [], []).like, 'Giant Polar Bear Skin')
})

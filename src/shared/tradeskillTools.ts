// shared/tradeskillTools.ts — which materials a combine gives back (a tool: File, Smithy Hammer, Pie
// Tin), one rule for the whole app (fork #60: a File counted once per combine).
//
// - A recipe line that says what happens to the material decides for that recipe: "Returned on
//   Success", "(returned)", "Not Returned on Success". One that says only "Returned on Failure" is
//   used up by a made combine.
// - A line that says nothing takes the word of the other recipes of the SAME TRADESKILL, the wiki's
//   and the guides'. Not of another tradeskill: Tinkering builds a Pie Tin into a Compass, and
//   Blacksmithing forges Skewers into a Smoker, while Baking gives both back.
//
// Main works the marks out once (ipc/tradeskills.ts); every count and cost reads `returnedOnSuccess`
// or, for a guide's list, `GuideMaterialLine.returned`.

import type { GuideMaterial, RecipeList } from './guideData'
import type { BookIngredient, BookRecipe, TradeskillBookPayload } from './tradeskillBook'
import { guideKey, recipeSlot, type GuidePayload } from './tradeskillGuide'
import type { Tradeskill } from './tradeskills'

const NOT_ON_SUCCESS = /\bnot returned/i
const ON_SUCCESS = /returned (?:up)?on (?:success|failure or success)|\(returned\)/i
const ANY_RETURN = /\breturn(?:s|ed)\b/i

/** What a recipe's own line says of a made combine: gives the material back, uses it up, or null for no word. */
function statedReturn(ingredient: Pick<BookIngredient, 'sources'>): boolean | null {
  const words = ingredient.sources ?? []
  if (words.some((word) => NOT_ON_SUCCESS.test(word))) return false
  if (words.some((word) => ON_SUCCESS.test(word))) return true
  return words.some((word) => ANY_RETURN.test(word)) ? false : null
}

/** A made combine gives this material back: the line's own word, else the mark main put on it. */
export function returnedOnSuccess(ingredient: BookIngredient): boolean {
  return statedReturn(ingredient) ?? ingredient.returned === true
}

/** Notes the tools a leveling route marks; a nested material belongs to the tradeskills that make its parent. */
function noteRoute(slots: Set<string>, guides: GuidePayload, skillsOf: ReadonlyMap<string, readonly Tradeskill[]>, tab: Tradeskill): void {
  const route = guides.leveling[tab]
  if (route === undefined) return
  const walk = (parent: string, materials: readonly GuideMaterial[]): void => {
    for (const material of materials) {
      const key = guideKey(guides, material.name)
      if (material.returned === true) for (const skill of skillsOf.get(parent) ?? [tab]) slots.add(recipeSlot(skill, key))
      walk(key, material.materials ?? [])
    }
  }
  for (const step of [...route.steps, ...route.alternates]) walk(guideKey(guides, step.item), step.materials)
}

function noteList(slots: Set<string>, guides: GuidePayload, list: RecipeList, tab: Tradeskill): void {
  for (const recipe of list.recipes) {
    for (const material of recipe.materials) {
      if (material.returned === true) slots.add(recipeSlot(recipe.tradeskill ?? tab, guideKey(guides, material.name)))
    }
  }
}

/** The tradeskills that make each item, by its key. */
function makersOf(recipes: readonly BookRecipe[]): Map<string, Tradeskill[]> {
  const out = new Map<string, Tradeskill[]>()
  for (const { key, tradeskill } of recipes) if (tradeskill !== undefined) out.set(key, [...(out.get(key) ?? []), tradeskill])
  return out
}

/** Every tool the wiki or a guide marks as given back, as "tradeskill|item key". */
export function returnedTools(recipes: readonly BookRecipe[], guides: GuidePayload): string[] {
  const slots = new Set<string>()
  for (const { tradeskill, ingredients } of recipes) {
    if (tradeskill === undefined) continue
    for (const i of ingredients) if (statedReturn(i) === true) slots.add(recipeSlot(tradeskill, i.key))
  }
  const skillsOf = makersOf(recipes)
  for (const tab of Object.keys(guides.leveling) as Tradeskill[]) noteRoute(slots, guides, skillsOf, tab)
  for (const [tab, list] of Object.entries(guides.recipes) as [Tradeskill, RecipeList][]) noteList(slots, guides, list, tab)
  return [...slots]
}

function marked(recipe: BookRecipe, tools: ReadonlySet<string>): BookRecipe {
  const { tradeskill } = recipe
  if (tradeskill === undefined) return recipe
  const isTool = (i: BookIngredient): boolean => statedReturn(i) === null && tools.has(recipeSlot(tradeskill, i.key))
  if (!recipe.ingredients.some(isTool)) return recipe
  return { ...recipe, ingredients: recipe.ingredients.map((i) => (isTool(i) ? { ...i, returned: true } : i)) }
}

/** The book and its guides with every tool marked, on the lines that do not say so themselves. */
export function withReturnedTools<T extends Pick<TradeskillBookPayload, 'recipes'>>(book: T, guides: GuidePayload): T & { guides: GuidePayload } {
  const tools = returnedTools(book.recipes, guides)
  const set = new Set(tools)
  return { ...book, recipes: book.recipes.map((recipe) => marked(recipe, set)), guides: { ...guides, tools } }
}

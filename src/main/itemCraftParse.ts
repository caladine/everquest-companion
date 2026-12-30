// itemCraftParse.ts — the lines of an item page's `|playercrafted` field: how the item is itself
// made. itemLookupParse.ts `parseCraftRecipes` wraps it (the prose fallback; that file's header has
// the bulleted shapes); split out when the bulletless layout below made that file too long.
//
// A SECOND LAYOUT, measured on the 2026-12 cache (11 pages: eight Crystalline Silk pieces, Cured
// Silk Cloak, Halfling Stouters, Vodka): no bullets, the tradeskill link alone on its line with the
// trivial in bare parentheses, then `:`-led detail and ingredient lines:
//     [[:Tailoring]] (108)                  [[Skill Brewing|Brewing]] (135)
//     :'''Yield:''' ''Crystalline Silk Cloak'' x1    :'''Yield: Halfling Stouters x3'''
//     :In: [[Deluxe Sewing Kit]], [[Loom]]   :In: [[Brew Barrel]]
//     :*1 x [[Cloak Pattern]]               :: {{SmIcon|585}} 1 x [[Vodka]] - Crafted
// A bare line is a recipe heading only when its link names a tradeskill (`tradeskillOf`); a bare
// `[[Fletching]]` line with nothing under it (two arrow pages) is a recipe that lists no materials.
//
// A THIRD LAYOUT, about 100 pages, nearly all Alchemy: the materials as links alone on a detail
// line, joined by `+` or one a line, with the yield inside the trivial's parentheses:
//     * [[Skill Alchemy|Alchemy]] (Trivial: 302, yields 5)     * [[Skill Brewing|Brewing]] (Trivial: 135)
//     ** [[Comfrey]] + [[Arnworth]] + [[Small Vial]] x 5        ** In [[Brewing Barrel]]:
//                                                               ** [[Kiola Nut]]
//
// A ROW WITH NO LINK names a material in words: one item (`1 x Red Roughy`), or a KIND of item
// (`1 x Egg of any kind`, `1 x Skin (See below)`), which carries `anyOf`: the items the page's own
// list says work, empty when it lists none.
//
// `(Trivial: 16 / 36 / 56)` (four arrow pages) states one trivial per nock of the row
// `[[Large Groove Nocks]] / [[Medium Groove Nocks]] / [[Small Groove Nocks]]`, in that order: the
// chart on the wiki's Skill Fletching page gives CLASS 1 Wood Point Arrow 16, 36 and 56 by nock. The
// recipe holds a row's first item, so it takes the first trivial.

import type { ItemCraftIngredient, ItemCraftRecipe } from '../shared/types'
import { tradeskillOf } from '../shared/tradeskills'
import { TRIVIAL_RE, bulletLines, firstLink } from './itemWikiLines'

/** The source list after an ingredient's link, past any parenthetical size or note: `(Med) - Bought`. */
const SOURCE_TAIL_RE = /^\s*(?:\([^()]*\)\s*)*-\s*(.+)$/

/** A material named in words, no link: `1 x Red Roughy - Fished (Western Wastes)`. The count is required: `One of:` is no material. */
const UNLINKED_ROW_RE = /^(\d+)\s*x\s+([^-]+?)(?:\s+-\s*(.+))?$/

/** The words that make an unlinked material a kind of item, not one item. */
const SEE_BELOW_RE = /\s*\(see below\)/i
const ANY_KIND_RE = /\bany\b/i

/** An ingredient row that links no item: the item or the kind its words name, or null. */
function parseUnlinkedRow(body: string): ItemCraftIngredient | null {
  const row = UNLINKED_ROW_RE.exec(body)
  if (row === null) return null
  const sources = row[3]?.split(',').map((s) => s.trim()).filter(Boolean) ?? []
  return {
    name: row[2].replace(SEE_BELOW_RE, ''),
    qty: Number(row[1]),
    ...(sources.length === 0 ? {} : { sources }),
    ...(SEE_BELOW_RE.test(row[2]) || ANY_KIND_RE.test(row[2]) ? { anyOf: [] } : {})
  }
}

/** One `::` ingredient row's item, quantity and source list. Null when the row names no
 *  item — we never invent an ingredient. */
function parseIngredientRow(body: string): ItemCraftIngredient | null {
  const link = firstLink(body)
  if (!link) return parseUnlinkedRow(body)
  const ing: ItemCraftIngredient = { name: link.label }
  const qty = /(\d+)\s*x\s*\[\[/.exec(body)
  if (qty) ing.qty = Number(qty[1])
  // " - Bought, Dropped" trails the link; read it only AFTER the link so an item name
  // containing a dash can't be mistaken for the source list. A parenthetical may sit between
  // the two (`[[Platemail Helm]] (Med) - Bought`, `[[Pie Tin]] (returned) - Crafted`).
  const close = body.indexOf(']]')
  const tail = close >= 0 ? SOURCE_TAIL_RE.exec(body.slice(close + 2)) : null
  const sources = tail ? tail[1].split(',').map((s) => s.trim()).filter(Boolean) : []
  if (sources.length > 0) ing.sources = sources
  return ing
}

/** Attach an ingredient row to the open recipe. Its lead is `::` (Gnome Kabobs) or, on some
 *  forty pages of the 2026-11-20 cache, `**:` (Fleeting Quiver: `**: {{SmIcon|1006}} 1 x [[Aviak
 *  Egg Oil]] - Crafted`), `***` (Ethira's Poison Antidote), a bare `**1 x [[Item]]` (Shadow
 *  Silk) or `:*1 x [[Item]]` (Crystalline Silk Cloak). A starred lead is an ingredient only when a
 *  quantity follows it: `:*See [[Patchwork Armor]]` is a pointer to another page, not a material.
 *  With no recipe open the row's text is kept as prose instead (it is not an ingredient of
 *  anything we read). */
function readIngredientRow(line: string, open: OpenRecipe | null, leftovers: string[]): void {
  const body = line.replace(/^[*:]+\s*/, '').replace(/\{\{[^}]*\}\}/g, '').trim()
  if (!open) {
    if (body) leftovers.push(body)
    return
  }
  const { recipe, trivials } = open
  const ing = parseIngredientRow(body)
  if (ing) recipe.ingredients.push(ing)
  // One trivial per item of an `A / B / C` row (the file header): the first is the listed item's.
  if (trivials.length > 1 && SLASH_ROW_RE.exec(body)?.[0].split('/').length === trivials.length) recipe.trivial = trivials[0]
}

/** An ingredient row's items to choose from: `[[A]] / [[B]] / [[C]]`. */
const SLASH_ROW_RE = /\[\[[^\]/]+\]\](?:\s*\/\s*\[\[[^\]/]+\]\])+/

/** One part of a material list line: `[[Small Vial]]` or `[[Small Vial]] x 5`, and nothing else. */
const LIST_PART_RE = /^\[\[[^\]]+\]\](?:\s*x\s*(\d+))?$/

/**
 * The materials of a detail line that is links alone (the file header's third layout), a repeated
 * item counted. Null for any other line: `[[Word of Souls]] (Trivial: 140)` is an item this one makes.
 */
function parseListLine(body: string): ItemCraftIngredient[] | null {
  const counts = new Map<string, number>()
  for (const part of body.split('+').map((s) => s.trim())) {
    const row = LIST_PART_RE.exec(part)
    const link = row === null ? null : firstLink(part)
    if (row === null || link === null) return null
    counts.set(link.label, (counts.get(link.label) ?? 0) + Number(row[1] ?? 1))
  }
  // A count of one is not on the line, so it is not stated here either.
  return [...counts].map(([name, qty]) => (qty === 1 ? { name } : { name, qty }))
}

/**
 * Takes a line of links alone as materials of the open recipe. One link by itself is a material only
 * under a recipe that states something (a trivial, a yield, a container): under a bare
 * `* [[Alchemy]]` it is what the item makes (Ant's Potion's two dose potions).
 */
function readListLine(body: string, open: OpenRecipe): void {
  const list = parseListLine(body)
  if (list === null) return
  if (list.length === 1 && !body.includes('+') && !open.statesTrivial && !statesSomething(open.recipe)) return
  open.recipe.ingredients.push(...list)
}

/** An ingredient row's lead (see `readIngredientRow`). */
function isIngredientLine(line: string): boolean {
  return line.startsWith('::') || /^(?:\*{2,}|:\*+):?\s*(?:\{\{[^}]*\}\}\s*)?\d+\s*x\s*\[\[/.test(line)
}

const YIELD_RE = /^'''\s*Yield:\s*(.+?)\s*'''(?:\s*x\s*(\d+))?/i
const YIELD_LEAD_RE = /^'''\s*Yield:\s*/i
const COUNT_TAIL_RE = /^(.*?)\s*\bx\s*(\d+)?$/

/** A yield's words without markup: `{{SmIcon|n}}` dropped, `[[Page|Label]]` to its label, bold and italic quotes off. */
function yieldText(s: string): string {
  return s
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * What a yield line makes: `'''Yield: X''' xN`, the count inside the bold (`'''Yield: X x3'''`), the
 * name after it (`'''Yield:''' ''X'' x1`, `'''Yield:''' [[X]] x1`), or only a count (`'''Yield: '''
 * x 10`: the item itself). Null for a line that is not a yield.
 */
function yieldOf(body: string): { item?: string; qty?: number } | null {
  if (!YIELD_LEAD_RE.test(body)) return null
  const y = YIELD_RE.exec(body)
  const named = y === null ? '' : yieldText(y[1])
  if (y?.[2] && named !== '') return { item: named, qty: Number(y[2]) }
  const rest = yieldText(body.replace(YIELD_LEAD_RE, ''))
  const counted = COUNT_TAIL_RE.exec(rest)
  const item = (counted === null ? rest : counted[1]).trim()
  const qty = counted?.[2]
  return { ...(item === '' ? {} : { item }), ...(qty === undefined ? {} : { qty: Number(qty) }) }
}

/** A detail line of the open recipe, its lead already cut: a yield, or `In [[Container]]:` (`In: [[Brew
 *  Barrel]]`). True when it was one and the open recipe took it. */
function applyCraftDetail(body: string, cur: ItemCraftRecipe): boolean {
  const y = yieldOf(body)
  if (y !== null) {
    if (y.item !== undefined) cur.yieldItem = y.item
    if (y.qty !== undefined) cur.yieldQty = y.qty
    return true
  }
  const inCont = /^In:?\s+(.+?):?\s*$/i.exec(body)
  if (!inCont) return false
  cur.container = firstLink(inCont[1])?.label ?? inCont[1].replace(/:$/, '').trim()
  return true
}

/** A `**` detail line of the open recipe. Any such line with no recipe open is prose. */
function readCraftDetail(body: string, open: OpenRecipe | null, leftovers: string[]): void {
  if (open === null) {
    if (body) leftovers.push(body)
  } else if (!applyCraftDetail(body, open.recipe)) readListLine(body, open)
}

/** The no-skill combines a page names in words (the file header): the word, before any `(...)`. */
const NO_SKILL_RE = /^(Non[- ]?Tradeskill|No[- ]Skill Combine|Intermediate Quest Result)\b/i

/** A bare heading line's trivial: `[[:Tailoring]] (108)`. */
const BARE_TRIVIAL_RE = /^\[\[[^\]]+\]\]\s*\((\d+)\)/

/** A heading's tradeskill word, and whether the recipe stands only once a detail or a material follows it. */
interface HeadingSkill {
  word: string
  /** Named in words, not by link (`* Non-Tradeskill (Quest)`): alone, it states no recipe we can read. */
  tentative: boolean
}

/** The tradeskill word a heading line opens a recipe with, or null when it opens none (file header). */
function headingSkill(line: string, body: string): HeadingSkill | null {
  const link = firstLink(body)
  if (line.startsWith('*') && link !== null) return { word: link.label, tentative: false }
  if (line.startsWith('*')) {
    const word = NO_SKILL_RE.exec(body)?.[1]
    return word === undefined ? null : { word, tentative: true }
  }
  return link !== null && body.startsWith('[[') && tradeskillOf(link.label) !== undefined ? { word: link.label, tentative: false } : null
}

/** The recipe the lines under a heading belong to, with what its heading says beside its fields. */
interface OpenRecipe {
  recipe: ItemCraftRecipe
  /** See `HeadingSkill`. */
  tentative: boolean
  /** The heading has a trivial, read or not (`>= 146`). */
  statesTrivial: boolean
  /** `(Trivial: 16 / 36 / 56)`: a trivial for each item of a row to choose from; empty otherwise. */
  trivials: number[]
}

const ANY_TRIVIAL_RE = /\(\s*Trivial:/i
const SLASH_TRIVIALS_RE = /\(\s*Trivial:\s*(\d+(?:\s*\/\s*\d+)+)\s*\)/i

/** The yield inside the trivial's parentheses: `(Trivial: 302, yields 5)`. */
const HEADING_YIELD_RE = /\(\s*Trivial:\s*\d+\s*,\s*yields\s+(\d+)\s*\)/i

/** A new recipe from a heading line, or null when the line opens none. */
function recipeHeading(line: string): OpenRecipe | null {
  const body = line.replace(/^\*+\s*/, '')
  const skill = headingSkill(line, body)
  if (skill === null) return null
  const recipe: ItemCraftRecipe = { tradeskill: skill.word, ingredients: [] }
  const tm = TRIVIAL_RE.exec(body) ?? (line.startsWith('*') ? null : BARE_TRIVIAL_RE.exec(body))
  if (tm) recipe.trivial = Number(tm[1])
  const made = HEADING_YIELD_RE.exec(body)
  if (made) recipe.yieldQty = Number(made[1])
  const trivials = SLASH_TRIVIALS_RE.exec(body)?.[1].split('/').map(Number) ?? []
  return { recipe, tentative: skill.tentative, statesTrivial: ANY_TRIVIAL_RE.test(body), trivials }
}

/** A recipe opened by a no-skill word stands only when the page states something of it: a yield, a container or a material. */
function statesSomething(recipe: ItemCraftRecipe): boolean {
  return recipe.ingredients.length > 0 || recipe.yieldItem !== undefined || recipe.container !== undefined
}

/** A bullet over a list of the items a kind can be: `These work (Confirmed in EQ Legends):`, `This works in place of the skin ...:`. */
const WORKS_RE = /\bworks?\b.*:$/i
/** One over the items it cannot be, or nobody has tried: `Confirmed to NOT work`, `These might work ...:`. */
const NOT_KNOWN_TO_WORK_RE = /\b(?:not|might|may)\s+work\b/i

/**
 * The items a page lists under its recipes as working for the kind a row names (`1 x Skin (See
 * below)`), in page order: the links under each bullet that says they work.
 */
function listedMembers(lines: readonly string[]): string[] {
  const members: string[] = []
  let works = false
  for (const line of lines) {
    if (!line.startsWith('**')) {
      works = line.startsWith('*') && WORKS_RE.test(line) && !NOT_KNOWN_TO_WORK_RE.test(line)
      continue
    }
    const link = works ? firstLink(line) : null
    if (link !== null && !members.includes(link.label)) members.push(link.label)
  }
  return members
}

/** Gives every kind the recipes name the page's own list; a page with no list leaves it empty. */
function fillKinds(recipes: readonly ItemCraftRecipe[], lines: readonly string[]): void {
  const kinds = recipes.flatMap((r) => r.ingredients).filter((i) => i.anyOf !== undefined)
  if (kinds.length === 0) return
  const members = listedMembers(lines)
  for (const kind of kinds) kind.anyOf = members
}

/**
 * The recipes a `|playercrafted` field states, and the lines no recipe took (the caller's prose
 * fallback). One `*` block per recipe (the tradeskill + its trivial), `** '''Yield: X''' xN`,
 * `** In [[Container]]:`, then `::` ingredient rows; or the bulletless layout above. A `*` bullet
 * with no link is a recipe only when it names a no-skill combine AND a yield, container or
 * material follows it (Dark Green Dye); `* Non-Tradeskill (Quest)` alone (Coin of Tash) is prose.
 */
export function readCraftRecipes(block: string): { recipes: ItemCraftRecipe[]; leftovers: string[] } {
  const recipes: ItemCraftRecipe[] = []
  const tentative = new Set<ItemCraftRecipe>()
  const leftovers: string[] = []
  const lines = bulletLines(block)
  let cur: OpenRecipe | null = null

  for (const line of lines) {
    if (isIngredientLine(line)) {
      readIngredientRow(line, cur, leftovers)
      continue
    }
    if (line.startsWith('**')) {
      readCraftDetail(line.replace(/^\*+\s*/, ''), cur, leftovers)
      continue
    }
    // A `:`-led detail line belongs to the open recipe; anything else so led is prose.
    if (line.startsWith(':')) {
      if (!cur || !applyCraftDetail(line.replace(/^:+\s*/, ''), cur.recipe)) leftovers.push(line)
      continue
    }
    const heading = recipeHeading(line)
    if (heading !== null) {
      cur = heading
      recipes.push(cur.recipe)
      // Its words stay prose too, for a page where nothing follows them.
      if (heading.tentative) {
        tentative.add(cur.recipe)
        leftovers.push(line.replace(/^\*+\s*/, ''))
      }
      continue
    }
    if (!line.startsWith('*')) {
      leftovers.push(line)
      continue
    }
    cur = null
    const body = line.replace(/^\*+\s*/, '')
    if (body) leftovers.push(body)
  }

  fillKinds(recipes, lines)
  return { recipes: recipes.filter((r) => !tentative.has(r) || statesSomething(r)), leftovers }
}

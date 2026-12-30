// cleanup/craftChain.ts — EVERYTHING AN ITEM CAN END UP IN (fork #59): the recipes that take it, those that take what they
// make, and so on, off the Tradeskills tab's own book (shared/tradeskillBook.ts). A material is only done with when the
// whole chain is: Spider Silk makes Silk Swatches, and those make armor far above their own trivial. Pure.

import { sourceItemKey } from '../itemSources'
import type { BookIndex, BookRecipe } from '../tradeskillBook'
import type { Tradeskill } from '../tradeskills'

/** How far up it looks; the data's longest chain is shorter. */
const DEPTH = 6

/** One tradeskill's recipes in a chain. */
export interface ChainSkill {
  /** absent: the wiki's word names no tradeskill */
  skill?: Tradeskill
  recipes: number
  /** the highest trivial, and what it makes */
  max: number
  top: string
  /** recipes with no trivial on the wiki */
  unrated: number
}

export interface ItemChain {
  skills: readonly ChainSkill[]
  /** every item along the way, the nearest first */
  made: readonly BookRecipe[]
  /** the names of what takes the item itself, by key */
  direct: ReadonlySet<string>
}

export interface CraftChain {
  of: (item: string) => ItemChain
}

const EMPTY: ItemChain = { skills: [], made: [], direct: new Set() }

function addRecipe(by: Map<string, ChainSkill>, r: BookRecipe): void {
  const at = r.tradeskill ?? ''
  const had = by.get(at) ?? { ...(r.tradeskill === undefined ? {} : { skill: r.tradeskill }), recipes: 0, max: 0, top: '', unrated: 0 }
  had.recipes += 1
  if (r.trivial === undefined) had.unrated += 1
  else if (r.trivial > had.max) {
    had.max = r.trivial
    had.top = r.item
  }
  by.set(at, had)
}

/** The recipes that take each material, by its key; a kind of item is taken by every item it can be. */
function takers(book: Pick<BookIndex, 'byId'>): Map<string, BookRecipe[]> {
  const out = new Map<string, BookRecipe[]>()
  for (const r of book.byId.values()) {
    for (const key of new Set(r.ingredients.flatMap((i) => i.members ?? [i]).flatMap((i) => [i.key, sourceItemKey(i.name)]))) {
      const list = out.get(key)
      if (list === undefined) out.set(key, [r])
      else list.push(r)
    }
  }
  return out
}

function walk(start: string, by: ReadonlyMap<string, readonly BookRecipe[]>): ItemChain {
  const first = by.get(start)
  if (first === undefined) return EMPTY
  const skills = new Map<string, ChainSkill>()
  const made = new Map<string, BookRecipe>()
  const seen = new Set<string>()
  let layer: readonly BookRecipe[] = first
  for (let d = 0; d < DEPTH && layer.length > 0; d++) {
    const next: BookRecipe[] = []
    for (const r of layer) {
      if (seen.has(r.id)) continue
      seen.add(r.id)
      addRecipe(skills, r)
      if (made.has(r.key) || r.key === start) continue
      made.set(r.key, r)
      next.push(...(by.get(r.key) ?? []))
    }
    layer = next
  }
  return { skills: [...skills.values()], made: [...made.values()], direct: new Set(first.map((r) => r.key)) }
}

/** The chains over a book, each worked out once. */
export function craftChain(book: Pick<BookIndex, 'byId'>): CraftChain {
  const by = takers(book)
  const done = new Map<string, ItemChain>()
  return {
    of: (item) => {
      const key = sourceItemKey(item)
      const had = done.get(key)
      if (had !== undefined) return had
      const chain = walk(key, by)
      done.set(key, chain)
      return chain
    }
  }
}

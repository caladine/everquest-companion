// shared/tradeskillKinds.ts — a material that is a KIND of item, not one: "Egg of any kind" in
// Noodles, "Skin (See below)" in the three Unfired Poison Vials, whose pages then list the skins
// that work (`ItemCraftIngredient.anyOf`, main/itemCraftParse.ts).
//
// - It is no item. Its key (`kindKey`) can match none, so nothing looks up a page, a price, a
//   merchant or a drop for it, and it is drawn as plain text.
// - Held: the sum over the items the page lists. A page that lists none leaves the count unknown
//   (null, a blank Have), never zero: no "can make" is claimed for such a recipe.
// - Price: none. The items of a kind cost what each costs, so no cost or total is stated, and the
//   line that says why names the kind apart from the materials the log has no purchase of.

/** One item the page says works, with the item database's key for it. */
export interface KindMember {
  name: string
  key: string
}

/** A material that may be a kind: `members` is set, and empty when the page lists no item. */
interface MaybeKind {
  name: string
  members?: readonly KindMember[]
}

/** A kind's key: the colon keeps it apart from every item's (`sourceItemKey` of a name). */
export function kindKey(name: string): string {
  return `any:${name.trim().toLowerCase()}`
}

/** The kind as the screens name it: "Egg of any kind" as the page has it, "Skin (any of several)". */
export function kindName(name: string): string {
  return /\bany\b/i.test(name) ? name : `${name} (any of several)`
}

/** The items a recipe's stored line takes: the one it names, or every item its page says works for a kind. */
export function lineItems(line: { name: string; anyOf?: readonly string[] }): readonly string[] {
  return line.anyOf ?? [line.name]
}

/** How many of a kind are held: every listed item's count together; null when the page lists none, or one's count is unknown. */
export function kindHeld(members: readonly KindMember[], one: (key: string, name: string) => number | null): number | null {
  if (members.length === 0) return null
  let sum = 0
  for (const member of members) {
    const held = one(member.key, member.name)
    if (held === null) return null
    sum += held
  }
  return sum
}

/** The names of the kinds among a recipe's materials. */
export function kindNames(materials: readonly MaybeKind[]): string[] {
  return materials.filter((m) => m.members !== undefined).map((m) => m.name)
}

/** Said where a kind's items would be listed, when its page lists none. */
export const KIND_UNLISTED_TEXT = 'The wiki does not say which items count.'

/** What a kind can be, whole, for the copied shopping list. */
export function kindText(members: readonly KindMember[]): string {
  return members.length === 0 ? KIND_UNLISTED_TEXT : `Any of: ${members.map((m) => m.name).join(', ')}.`
}

/**
 * Why there is no price: "No total: your log has no price for Ruby, and Skin (any of several) has
 * no one price." `missing` is the clause for the materials the log says nothing of, '' for none.
 */
export function noPriceText(lead: string, missing: string, kinds: readonly string[]): string {
  const own = kinds.length === 0 ? '' : `${kinds.join(' and ')} ${kinds.length === 1 ? 'has' : 'have'} no one price`
  return `${lead}: ${[missing, own].filter((part) => part !== '').join(', and ')}.`
}

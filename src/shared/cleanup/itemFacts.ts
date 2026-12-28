// cleanup/itemFacts.ts — WHAT THE ITEM DATA SAYS THAT SPEAKS AGAINST THROWING AN ITEM AWAY (the Inventory tab's
// Cleanup, fork #59; requirements/inventory.md): the shape main answers per item beside its other facts
// (`ItemRowFacts.cleanup`, main/itemCleanupFacts.ts), and the two rules read from a drop. Pure.

/** Zones where every drop counts as raid loot, whoever drops it (owner's rule: "raid targets and the three planes"). */
const RAID_ZONE = /^(?:the )?(?:plane of (?:fear|hate|sky)|veeshan's peak|temple of veeshan)/i

export const isRaidZone = (zone: string): boolean => RAID_ZONE.test(zone)

/** A mob with a name of its own ("Noble Dojorn"), not one of many ("a large spider"). */
export const isNamedMob = (mob: string): boolean => /^[A-Z]/.test(mob) && !/^(?:An?|The) [a-z]/.test(mob)

export interface CleanupItemFacts {
  /** every zone a mob that drops it is in */
  zones: string[]
  /** a drop with no zone stated, or no drop known at all: `zones` may miss one */
  zonesOpen?: true
  /** a raid mob or raid zone drops it: "Noble Dojorn, Plane of Sky" */
  raid?: string
  /** its one known dropper, when that is a named mob */
  lone?: string
  /** the data says somewhere it comes from: a drop in a zone, a merchant, a recipe, a quest, foraging */
  sourced?: true
  /** the page's own `Value:` line, in copper */
  value?: number
  /** the page misses its picture, weight or class line: nobody finished it */
  unfinished?: true
  /** the page has a warning, or a note on its recipes the app cannot read */
  oddPage?: true
  food?: true
  temporary?: true
  /** its window says Quest, or its wiki page is linked to a quest: nothing here says that a quest takes it */
  questFlag?: true
  noTrade?: true
  /** an item named alike has a use ("Rune of Fennin" beside "Rune of Karana"), so this one may too */
  like?: string
}

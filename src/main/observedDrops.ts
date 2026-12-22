// observedDrops.ts — the mob page's drop-database figures from the wiki's data pack, offline (shared/observedDrops.ts;
// owner, 2026-12-22, requirements/drop-db-submit.md). main/wikiDrops.ts answers with these while the player's live
// switch is off or the wiki cannot be reached. The file is read on the first mob page that asks (data/corpusFiles.ts),
// never at launch, and asks nothing of the network.

import { readCorpus } from './data/corpusFiles'
import { observedDropRows, observedItemDroppers, type ObservedDropsFile, type ObservedItemDroppers } from '../shared/observedDrops'
import { wikiDropShares, type WikiDropsPack } from '../shared/wikiDrops'

/**
 * The pack's figures for `names` (folded the wiki's way, `wikiDropsNames`) on the page's zone, each share stamped with
 * the pack's build time; null when the pack has no report off any of them. `file` for tests.
 */
export function observedDropsPack(names: readonly string[], zone: string | undefined, file = readCorpus('observedDrops') as ObservedDropsFile): WikiDropsPack | null {
  const rows = observedDropRows(file, names)
  if (rows.length === 0) return null
  const shares = wikiDropShares(rows, zone)
  return { shares: { ...shares, items: shares.items.map((s) => ({ ...s, asOf: file.packBuiltAt })) }, builtAt: file.packBuiltAt }
}

/** The longest item name main takes from a renderer (the wiki's own title limit). */
const ITEM_NAME_MAX = 256

/**
 * The item page's wiki figures on Who drops it (shared/observedDrops.ts `observedItemDroppers`): the mobs the pack's copy has
 * reports of `item` off, with the pack's date; null when none, or when `item` is no usable name (it comes from a
 * renderer). `file` for tests.
 */
export function observedItemDroppersFor(item: unknown, file?: ObservedDropsFile): ObservedItemDroppers | null {
  if (typeof item !== 'string' || item.trim() === '' || item.length > ITEM_NAME_MAX) return null
  const f = file ?? (readCorpus('observedDrops') as ObservedDropsFile)
  const droppers = observedItemDroppers(f, item)
  return droppers.length === 0 ? null : { builtAt: f.packBuiltAt, droppers }
}

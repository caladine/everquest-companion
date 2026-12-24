// THE QUEUE ITEM 8 STEP of the Inventory tab spec (plan U8: "Could merge stacks" and "No plan needs it"), next door
// because inventory-tab.e2e.mts is at the max-lines budget and the rule is to split, never ratchet
// (inventoryRewriteSteps.mts, conCardChipSteps.mts). The spec owns the order, the dump and the helpers it hands in.

import type { Locator, Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

/** Three stacks of one item ID that two hold, for the spec's dump (the owner's bank had 18, 1 and 1 Scrap Metal on
 *  2026-12-22, as two IDs: one here). */
export const MERGE_ROWS = ['Bank3\tScrap Metal\t13198\t18\t0', 'Bank4\tScrap Metal\t13198\t1\t0', 'Bank5\tScrap Metal\t13198\t1\t0']

/** A test id's selector, and the tab's row count: the spec's own, kept here once for both files. */
export const at = (id: string): string => `[data-testid="${id}"]`
export const COUNT = '[data-testid="inventory-count"]'

/** What the spec hands in: its Everywhere count and its own readers. */
export interface PlanChipsCtx {
  all: number
  counted: (p: Page, want: string) => Promise<string>
  text: (p: Page, sel: string) => Promise<string>
  rowOf: (p: Page, name: string) => Locator
  shoot: (p: Page, name: string, width?: number) => Promise<void>
}

/** Queue item 8 (plan U8): "Could merge stacks" lists the Scrap Metal, its Count hover says the stacks; "No plan needs it"
 *  lists what its button counts, never worn gear, a Plane of Sky item, a key ring entry or a bag. */
export async function stepPlanChips(p: Page, x: PlanChipsCtx): Promise<void> {
  const { all, counted, text, rowOf, shoot } = x
  // The last step's search is cleared: the buttons count every row again before they are read.
  await counted(p, `${String(all)} of ${String(all)}`)
  const merge = await settle(() => text(p, at('inventory-use-chip-merge')), (t) => /\(\d+\)$/.test(t), { timeoutMs: 30_000 })
  check('Could merge stacks counts the one item that fewer stacks hold', merge === 'Could merge stacks (1)', merge)
  await p.click(at('inventory-use-chip-merge'))
  check('…and lists it', (await counted(p, `1 of ${String(all)}`)).startsWith('1 of') && (await rowOf(p, 'Scrap Metal').count()) === 1, await text(p, COUNT))
  const hover = (await rowOf(p, 'Scrap Metal').locator('td[title*="stacks"]').first().getAttribute('title').catch(() => null)) ?? ''
  check('…its Count hover says the stacks', hover === '3 stacks (18, 1, 1): 2 would hold them', hover)
  await shoot(p, 'item8-merge', 1100)
  await p.click(at('inventory-use-chip-merge'))
  const plan = await settle(() => text(p, at('inventory-use-chip-noplan')), (t) => /\(\d+\)$/.test(t), { timeoutMs: 30_000 })
  const n = Number(/\((\d+)\)$/.exec(plan)?.[1] ?? '-1')
  check('No plan needs it has a count', n >= 1, plan)
  await p.click(at('inventory-use-chip-noplan'))
  check('…and lists that many', (await counted(p, `${String(n)} of ${String(all)}`)) === `${String(n)} of ${String(all)}`, await text(p, COUNT))
  for (const name of ['Crown of Rile', 'Silken Strands', 'Cloak of Flames', 'Spacious Rucksack']) check(`…not ${name}`, (await rowOf(p, name).count()) === 0)
  await shoot(p, 'item8-noplan', 1100)
  await p.click(at('inventory-use-chip-noplan'))
  await counted(p, `${String(all)} of ${String(all)}`)
}

// itemLaunchClass.ts — do this item's penalties GROW with the upgrade tier, or shrink toward 0 as most do (shared/
// itemUpgrade.ts PENALTIES)? Owner, 2026-12-10: "the old stuff did shrink to 0, the new kunark stuff appears to do the
// opposite, but there is no way from the item to tell this". The item window carries no flag.
//
// THREE SOURCES, IN ORDER (owner, 2026-12-22, the competitor scan's candidate 2: "do whatever you think for now and
// I'll also review later"; the coordinator's review the same day):
//   1. A GAME WINDOW. `MEASURED_GROW` / `MEASURED_SHRINK`: items an owner's window showed growing or shrinking. Add a
//      name to either only from a game window.
//   2. THE WIKI'S FLAG. Since its ItemLevelSlider rules rev 5 the wiki marks an item whose penalties grow with
//      `|Neg=yes` on its page (`amplifyNegatives`; Eye of Zomm reads the same flag); the parser stores it on the record
//      (`ItemKnowledge.amplifyNegatives`, items.json). A flag says grow. NO FLAG SAYS NOTHING: on 2026-12-22 the wiki
//      flagged one item (Bracer of the Feeble) and missed both items the windows showed growing (Rod of Annihilation,
//      Bracer of the Witless), so an absent flag never makes an item shrink.
//   3. THE PROXY (2026-12-10): new since the launch = stating a penalty under no name the last pre-launch items.json
//      (522e695ed, 2026-12-07) had one under. `data/penalty-items-before-kunark.json` lists every such pre-launch name,
//      written by scripts/community/gen-penalty-items-before-kunark.mts; pinned, so a delta needs no re-run. The era
//      banner does not split them (the Fungus Covered Scale Tunic is Kunark-bannered and old). What the windows fit is
//      the item ID (MEASURED.md "Penalties"), which the app does not hold for an item nobody owns.
// An item the app knows no page for is UNKNOWN and shrinks.

import baseline from './data/penalty-items-before-kunark.json'
import { itemKey } from './itemsDb'
import { statesPenalty } from '../shared/itemUpgrade'
import type { ItemStatBlock } from '../shared/itemStats'

const BEFORE_LAUNCH: ReadonlySet<string> = new Set(baseline.keys)

/**
 * Items a game window showed GROWING (neither is flagged `|Neg=yes` on 2026-12-22).
 *   Rod of Annihilation (owner, 2026-12-14): page Mana -500, INT -200; +4 read Mana -700, INT -280, +10 Mana -1000,
 *     INT -400.
 *   Bracer of the Witless (owner, 2026-12-10 and 2026-12-14; EQL's ID 181451): page Mana -45, INT/WIS/CHA -15, SV Fire
 *     -10; +1 at 1/2 read Mana -52, INT/WIS/CHA -17, SV Fire -11; +2 Mana -54, -18, -12. Its mirror twin, Bracer of the
 *     Feeble, is the one item the wiki flags.
 */
const MEASURED_GROW: ReadonlySet<string> = new Set(['rod of annihilation', 'bracer of the witless'])

/**
 * Items a game window showed SHRINKING. Tainted Shield of Blessed Faith (owner, 2026-12-17; page 74217, AC 10, STR +5,
 * CHA -5, HP -10, Mana -10, SV Disease +10): +4 read HP/Mana -6, CHA -1; +5 at 5/32 HP/Mana -5 and no Charisma line
 * (growing would say -14 and -9, -15 and -10). The proxy grew it (a page written after the launch).
 */
const MEASURED_SHRINK: ReadonlySet<string> = new Set(['tainted shield of blessed faith'])

/**
 * Whether this item's penalties GROW with the tier: the app knows its page (`page`, undefined for an unknown item), its
 * block states a penalty, and then, in order: a window (`MEASURED_SHRINK` no, `MEASURED_GROW` yes), the page's
 * `|Neg=yes` (`amplifyNegatives`, the record's: yes), else the proxy (no pre-launch item stating a penalty went by its
 * name or its page's title). `name` as written, ` +N` or not.
 */
export function penaltiesGrowFor(name: string, page: string | undefined, stats: ItemStatBlock | undefined, amplifyNegatives: boolean | undefined): boolean {
  if (page === undefined || stats === undefined || !statesPenalty(stats)) return false
  const keys = [itemKey(name), itemKey(page)]
  if (keys.some((k) => MEASURED_SHRINK.has(k))) return false
  if (keys.some((k) => MEASURED_GROW.has(k)) || amplifyNegatives === true) return true
  return !keys.some((k) => BEFORE_LAUNCH.has(k))
}

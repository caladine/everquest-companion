// itemLaunchClass.ts — do this item's penalties GROW with the upgrade tier, or shrink toward 0 as most do (shared/
// itemUpgrade.ts PENALTIES)? Owner, 2026-12-10: "the old stuff did shrink to 0, the new kunark stuff appears to do the
// opposite, but there is no way from the item to tell this". The item window carries no flag.
//
// THE WIKI'S FLAG IS THE RULE (owner, 2026-12-22, the competitor scan's candidate 2: "do whatever you think for now and
// I'll also review later"). Since its ItemLevelSlider rules rev 5 the wiki marks an item whose penalties grow with
// `|Neg=yes` on its page (`amplifyNegatives`; Eye of Zomm reads the same flag): the parser stores it on the record
// (`ItemKnowledge.amplifyNegatives`, items.json), and every other item shrinks. It replaced a proxy (2026-12-10 to
// 2026-12-22): "new since the launch" = stating a penalty under no name the last pre-launch items.json (522e695ed) had
// one under, a baked list of 342 names. The proxy grew the two classic Kunark items the wiki wrote up after the
// launch (Tainted Shield of Blessed Faith, whose windows shrink; Demi Lich Skullcap) and Iksar Hide Manual, none of
// which the wiki flags. Editors fix a wrong item on the wiki, and the next delta brings it in.
//
// A GAME WINDOW BEATS THE WIKI. `MEASURED_GROW` lists items an owner's window showed growing that the wiki does not
// flag; `MEASURED_SHRINK` the mirror. Add a name to either only from a game window. On 2026-12-22 the wiki flagged one
// item (Bracer of the Feeble, which grows here too) and missed two measured growers (below).

import { itemKey } from './itemsDb'
import { statesPenalty } from '../shared/itemUpgrade'
import type { ItemStatBlock } from '../shared/itemStats'

/**
 * Items a game window showed GROWING that the wiki does not flag `|Neg=yes` (2026-12-22).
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
 * (growing would say -14 and -9, -15 and -10). The wiki agrees (no flag); kept so a later flag cannot override a window.
 */
const MEASURED_SHRINK: ReadonlySet<string> = new Set(['tainted shield of blessed faith'])

/**
 * Whether this item's penalties GROW with the tier: the app knows its page (`page`, undefined for an unknown item), its
 * block states a penalty, no window showed it shrinking (`MEASURED_SHRINK`), and either a window showed it growing
 * (`MEASURED_GROW`) or its page says `|Neg=yes` (`amplifyNegatives`, the record's). `name` as written, ` +N` or not.
 */
export function penaltiesGrowFor(name: string, page: string | undefined, stats: ItemStatBlock | undefined, amplifyNegatives: boolean | undefined): boolean {
  if (page === undefined || stats === undefined || !statesPenalty(stats)) return false
  const keys = [itemKey(name), itemKey(page)]
  if (keys.some((k) => MEASURED_SHRINK.has(k))) return false
  if (keys.some((k) => MEASURED_GROW.has(k))) return true
  return amplifyNegatives === true
}

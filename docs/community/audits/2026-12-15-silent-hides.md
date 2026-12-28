# Lists that hide rows by a rule, and the way back (2026-12-15)

Owner, after the Gear tab hid Blessed Guardian and Champion Arrows for a Cazic Thule character with no filter on screen: "we need to make
sure nothing is ever hidden if we don't have a filter to bring it back". The rule: [STYLE_GUIDE.md](../agent/STYLE_GUIDE.md), "Nothing is
hidden without a way back". Traps in counting: [areas/app-ui.md](../agent/areas/app-ui.md), "Counting what a filter hides".

Every list below has a control and an "N hidden: <reason> · Show" line (`components/HiddenByFiltersNote.tsx`). Add a row when a new rule
hides something.

## Not covered yet

- A row that two rules refuse is counted under neither.
- The Leveling Guide has no Clear filters, and its minimums count whole zones only.
- The Overview card and the overlays have no control or count for the meter scope (You, Group). Only the Combat tab has.
- Exaltations' owned and missing chips and its "No charges" rule were not checked.
- Quests' "not out yet" switch resets at launch like the tab's other filters (`lib/searchReset.ts`). Gaps' spell vendor "Show done" lasts for
  the session.

## Every list and its rule

"Era chip" is the menu of releases. "Not out yet" is its row "Also show what is not out yet".

| Screen | List | What hides rows | Control |
| --- | --- | --- | --- |
| Gear, Best in slot, Plan | items | another deity | Deity chip |
| Plan | route | not out yet or undated, releases | Era chip |
| Exaltations | donors | not out yet, releases, non-equippable, Usable by me, class | chips |
| Pets | wish list, exaltations to get, Best in slot | not out yet, releases | Era chip |
| Pets | Storage | what the pets cannot wear | switch |
| Mobs | zone roster, search | not out yet, releases | Era chip |
| Maps | mob pane, pins, Drops by mob | commons ("a", "an") | Hide unnamed |
| Maps | mob pane, zone picker, Voidlings, Loot here, Drops by mob | not out yet, releases | Era chip |
| Maps | mob pane, Loot here, Drops by mob | Raid or Normal view | toolbar toggle; Show means All |
| Maps | Drops by mob, mob card | junk | Hide junk (the quick card takes no pointer: count only) |
| Maps | Drops by mob | Named only | chip |
| Maps | Closest port | routes you cannot use | Can use |
| Bosses | board | mini bosses, releases | Show mini bosses, Era chip |
| Loot | ledger, inventory rows, Notable pickups | tradeskill items (off by default) | Hide tradeskill items |
| Bazaar | items | No Drop (on by default) | Hide No Drop |
| Tradeskills | Route | trivial recipes | Hide trivial |
| Gaps | mobs, names | marked as player | Unmark, in the list of marked names |
| Gaps | all | days back | the field; Show widens it just enough |
| Gaps | spell vendor updates | done | Show done |
| Buffs | message diagnostics | unknown verdict, past the first 200 | Hide unknown |
| Combat | damage and heal meters | You or Group scope | toggle; Show means Everyone |
| Quests | browse | not out yet, releases | Era chip |
| Leveling | Guide | era, wish list, raids, minimums, Best only | switches, fields, Era chip |
| Leveling | Best spells catalogue | other classes | toggle |
| Collections | chapters, pages | completed | Show completed |
| Alt. Adv. | sub-tabs, search | other classes | Usable by these classes; Show means All AAs |
| Achievements | Slayer plan | level cap, No faction hits, not out yet, releases | box, switch, Era chip |

The Show of a releases line ticks every release on that tab (`lib/useEraFilter.useEraShowAll`). Where no one setter exists, the line's hover
names the Era chip.

## Out of the game: no switch and no count

- Spells taken out of play (`ownersKeep`, `applySpellRemovals`): shown only when the player's book has them.
- Voidlings the game removed (`shared/voidlings.ts`).
- Best in slot and Plan: unobtainable, Temporary, Summoned and Class: NONE items (`bisSheet.neverPlaced`, `gear.isRecommendable`). A held copy
  still counts.
- Items a newer one replaced. Owner: "we don't need a filter and we never want to see replaced items". One the player holds still shows where it
  is worn or held, tagged "replaced by X".

"Lore placed once" on Best in slot is a rule of the set, not a hidden row.

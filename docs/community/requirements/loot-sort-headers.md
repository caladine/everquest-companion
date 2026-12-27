# loot-sort-headers: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-13 | owner | The Loot tab's grouped table sorts by clicking its column headers, like the other tabs, instead of the Sort dropdown. | built (every column sorts, a second click flips it; the old stored `eq.lootSort` choice still reads) |
| 2026-11-19 | owner (the bug hunt of that day) | A lore or quest item looted with the Loot tab open, or already on screen when the app starts on the Loot tab, got no Notable pickups chip until the tab was left and reopened. | built (`lib/itemMarks.ts`; the trap: `../agent/areas/inventory.md`, "Loot tab") |
| 2026-11-23 | owner (answering the bug hunt's open questions): "LOOT drops? probalby per character instead" | The Loot tab's Group by item is remembered per character. | built, on by default |
| 2026-11-27 | owner ("lets do all the agent's recommendations", duplicate item H, dup-ui-b-6) | Loot times read 24-hour in the shape of the timeslice caption above the ledger: "Aug 5, 20:26", not "Aug 05, 08:26 PM". The App source and the Engine source print the same string. | built: `formatShortStamp` in `lib/formatDate.ts` and the engine's `views/loot.rs` render the same shape; change both |
| 2026-12-05 | owner, with Malkil's logs: "See if you can use this along with my stats to help us ... in all aspects of the app ... loot" | (audit finding) One item showed one label with two numbers: the grouped table's Times looted counts each stack's size (Task #47), the item card's Times looted counts loot lines (Malkil's Spiderling Silk: 990 in the table, 706 on the card). | built, not seen on screen: the card keeps its line count and adds "990 items, stacks counted" under it when stacks make more. Neither label changed. |
| 2026-12-16 | owner (Loot tab screenshot) | the filters conform, and the tradeskill one sits with them and "should filter everything" (full words and status: ui-consistency.md, last row) | built, seen in the e2e harness only: Group by item is a choice of two tables, so it is the pair By item / Every loot, still remembered per character; the rest are chips |

# sky-cleanup-count: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

See also: [fix-sky-turnin-undo.md](fix-sky-turnin-undo.md) (undo, reset and crediting of Sky turn-ins), [sky-rune-count.md](sky-rune-count.md) and [sky-quest-overlay.md](sky-quest-overlay.md).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-09-26 | SwedishLesbian (upstream #73); owner 2026-11-19 | "If you give the items in a trade, EQC will continue to report it as part of cleanup. fix is allow users to manually change quantity." Owner, 2026-11-19: address the original repo's recent issues in the fork where they still remain. For this request that replaces the 2026-09-28 "not ours to build" (ISSUES.md), for the pencil only: no count logic changes. | built: the Cleanup row's Held cell has the quest row's pencil; 0 takes the row off |
| 2026-11-19 | owner (the bug hunt of that day: "do a big hunt review for other issues in our code, logic issues, code issues, intention for the feature issues. Fix things that you validate are real"; "continue to add unit tests") | Found in the upstream #73 fix: a Cleanup row set to 0 by hand could not be taken back from the Cleanup tab, and the chip pointed at a quest row that "Hide turned in" usually hides; a count over 99,999 was dropped and also deleted the count already in force. | built: the tab lists what a hand-set count took off, one chip an item, and removing the chip brings the row back; an out-of-range count changes nothing |
| 2026-12-02 | owner | On the Cleanup tab: "a button at top to [hide not turned in] so I don't see all this noise" (each row listed every Sky quest using the item, two lines each, mostly grey "you hold X of Y needed" lines). Then: "the cleanup should be about what is SAFE to clean up." Display only: no change to which items the turn-in rule lists, to any count, set or merge reading, or to the caveat banner. | built: only the safe rows, one reason line each, the quests behind "Why: N quests"; the rest under "Show items worth keeping (N)", off by default and remembered. The tab's count is the safe rows |

# loot-era-filter: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

The Loot tab's era filter and era chip: which expansion a looted (or held) item belongs to, so the
Kunark items can be told from the classic ones. Related: loot-epic-items.md (the same toolbar).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-09 | the owner ("we need more filters and searches or whatever. He wants to optionally limit by era"), after a player (Null, Discord) asked for "some way to know what items are Kunark drops and what items are not", to find the Kunark items he stuffed in Equipment storage and evaluate them later | an optional era limit on what you looted and hold | built; the control was replaced by the Era chip in the next row. The limit filters the flat ledger, the grouped table and the items known only from the inventory. A row of a later expansion than classic carries an era chip ("Kunark"; the hover names every expansion the item belongs to). THE RULE (`shared/itemEra.ts`): the item page's era banner when it names an expansion; a banner that names none but is out of era (FearHateRevamp, HoleVP, Unknown) leaves it unknown; else every expansion its drop sources' zones belong to, or the dropper's own banner when its zones name none; else unknown. An item of several expansions is under each |
| 2026-12-12 | owner | "all tabs that show gear or mobs need an expandable chip for era, so i can limit it" | built: the Era select became the shared Era chip, remembered across restarts. Unticking Classic and Nektropos is the old "Kunark" pick; unticking Kunark is the old "Classic" pick. An item no release names is left out of the first and stays in the second. A Nektropos drop is its own release. Rules: `../agent/areas/eras.md`, "One era control per tab" |

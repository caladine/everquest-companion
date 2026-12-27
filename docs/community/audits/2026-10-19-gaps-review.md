# Wiki Gaps review, 2026-10-19

What stood between the Wiki Gaps tab and its goal: "get the wiki updated the most efficient way by helping the user have all the
correct information ahead of time". 76 findings, 52 after joining. **The owner's eight decisions and nearly all findings are built**,
held by `tests/gapsReview.test.mts` and `gaps_review_tests.rs`. The rules that came of it are in
[areas/gaps-and-wiki.md](../agent/areas/gaps-and-wiki.md). Kept here: the decisions, what was found right or refuted, and what is
left.

## The owner's decisions

1. Difficulty tiers are one place and do not change a mob's level. `| level` keeps every con, a rate keeps every kill, and no line
   carries a tier comment. (A shift of -2 to +4 levels between tiers cannot be told from ordinary spread.)
2. A `+N` item is its base item, everywhere.
3. `|common_loot` is read as well as `|known_loot`, and a copied page puts each drop under the field the wiki uses for it.
4. Hails and cons file unknown NPCs. Known players are taken out, and a doubtful name is marked "may be a player", with a permanent
   "mark as player".
5. A Done button on a row, with "show done" to bring rows back.
6. `* None` only where the log proves none; blank otherwise.
7. A spell page may be filled from the game's own spell files ("as long as this doesn't cause issues with any sort of EQL
   scanner"). They are files at rest; nothing touches the game's process.
8. "Check wiki" stays the default chip. The data's date goes in its hover and in one caption.

## Refuted, or measured and fine

- **Faction names split by spelling:** of 93 names in the log 4 had no match, and one of those was a spelling
  (`Opal Darkbriar`, the wiki's `Opal Dark Briar`).
- **The levitation message read as a zone:** guarded in the parser (`world.rs`).
- **Pairing a faction line with a kill within 2.5 s** is sound: no death claimed a faction twice, and all 761 unclaimed lines were
  more than 10 s from any death.
- **The merchants' exact name check** is harmless: none was reachable only through a page with a zone in its title.
- **The engine's cap of 500 rows** is far off (the largest list had 104).
- The NPC-only spell page's text and category match 321 and 311 of 354 such pages; `npc_<name>.png` matches 6,207 of 7,355 real
  picture names.
- 97 spell pages outside `spells.json` are item or mob pages with a spell box, deleted pages and aliases. No spell is missed.

## Not offered, because the log cannot say it

Respawn time from the gap between deaths (it bottoms out at 60 s for every common name), a mob's race, an item's `|effect` (all 17,610
activation lines are Exaltation procs), the class and level of a first cast, summons, enrage and immunity (no such lines in Legends).

## Left

- Copy list in the grouped view copies the flat list, not the zone and mob order. Low.
- A new mob page lists the members of a loot group one by one, where the Drops rows file the group. The wiki does both. Low.

# MEASURED.md history

Dated records moved out of docs/community/agent/MEASURED.md on 2026-12-22 (owner-approved docs cleanup): finished branches' run logs, superseded measurements and closed items. Moved whole, not rewritten; each heading is the section they came from. The laws and current facts stay in MEASURED.md, with a one-line pointer here where each record was.

## /outputfile dumps

- **No earlier inventory export survives (2026-12-06, the owner's install and both app data folders searched at 22:20).**
  The owner said he had exported with the Dragon's Hoard open before; no `Hoard N` row for Drywrought exists in any file
  on disk (only `Malkil_oggok-Inventory.txt` has them), and no older copy of `Drywrought_oggok-Inventory.txt` exists:
  the game overwrote it, and the app stored only the newest read's counts. Since 2026-12-06 an archive keeps a copy of
  the export and the per-storage counts beside the segment (BRANCH_NOTES "AN ARCHIVE KEEPS THE EXPORTS").

## Respawn constants from the owner's kills (2026-10-25)

- Cost of learning every mob's gaps (respawn-first-sight): no slower (Oct log 105 MB: 28 s vs 30 s; Aug-Oct 334 MB: 85 s vs 91 s); respawn snapshot 5.5 KB to 72 KB and 125 KB.

## From the 2026-11-19 issue sweep

- 2026-11-19, committed mobs.json + mobRaces.json (8,154 catalog mobs), branch matcher: the
  `yieldsTo` rule changes the facts of exactly one mob, An emerald drake (page race Dragon, level 8
  ~ 14, Butcherblock Mountains): { race: 'dragon', nameTerm: null } becomes { race: '', nameTerm:
  'drakes' }. Mobs matching `True Dragons`: 84 before, 83 after. Mobs matching the You Call That a
  Dragon? line: 309 before, 310 after.
- Checked in code by this change: the real parser types `You have become better at Fishing! (127)`
  as Kind::SkillUp with skill `Fishing` and value 127 (test in skills.rs).
- The module gives 736 combines (606 made, 130 failed) over 43 items; 215 paired raises (Jewelry
  Making 204, Brewing 7, Baking 4); Gold Malachite Bracelet 92 made, 29 failed, 33 raises, 114
  to 146. A line-by-line count of the same file agrees on every number.
- Merchants, whole archive: 680 purchase lines, 3,951 items of 555 distinct names, 57,811 pp;
  1,258 sale lines over 375 names, 45,815 pp. Most rows are not tradeskill goods (spell scrolls,
  drink, loot sold).
- Snapshot: 149 KB as JSON (bought 92, sold 44, items 10, spans 1.2, depot 1.1, levels 0.4).
- The engine's `crafting` module on a copy of the live log (`parity --snapshots`, debug build,
  79 s): fishing 131 casts, 64 caught, 62 nothing, 4 lost bait, 16 spilled, 2 pole broke, 5 item
  rows adding up to 59; forage 550 found, 588 failed, 19 item rows adding up to 550. A line count
  of the same file agrees on every number and on every item's count. Both sessions were 0: no
  fishing or forage line follows the log's newest offline gap.
- Snapshot on the live log: 26.6 KB as JSON, 1.7 KB of it new (fishing 0.5, forage 1.2). The live
  log has no combine, so its `items`, `levels`, `spans` and `depot` are empty and no
  by-product line was there to count.
- Measured in the hidden e2e app, fresh install, default window (inner 1280 x 860, 100%), every
  group open: the drawer is 820 px tall. At 14 px text in 32 px rows the open menu was 841 px and
  scrolled by 21 px: 20 destination rows of 32 px (Overview, seven under Stats/Data with Skills, nine
  under Research, two under Config, Preferences), three group headings of 28 px, and the Send
  feedback row at 57.4 px.
- The Send feedback row is 41.8 px when the menu fits. It read 57.4 px only because the menu was
  overflowing: the scrollbar narrows the text column and the row's second line ("Off in the
  community build") wraps. So the true overflow at 32 px rows was about 5 px, the Skills row, and
  the scrollbar it caused made it 21.

## Instance lines (2026-12-14, the owner's log, archives and .bak, Aug 12 to Dec 14, merged and deduped) / A pick or a step into the instance (2026-12-16, fork #33)

| | before | now |
| --- | --- | --- |
| Removal lines, inside (owner / Malkil) | 266 of 269 / 409 of 417 | 267 / 415 |
| Removal lines, outside | 85 of 87 / 87 of 89 | 86 / 88 |
| Dated picks read as the open tier | 50 of 52 / 79 of 82 | 52 / 82 |
| Clocks with a minute or more out, named before the earliest time | 14 of 92 / 0 of 22 | 0 of 94 / 0 of 21 |
| The same, named within 10 s of the latest time | 19 / 3 | 28 / 5 |

- Without the mob rule the 14 are 7 (that rule is scored on its own kind of evidence; the last line of the table is not). No case that was right is wrong now.
- The counts differ a little from the section above (267 and 88): these are per stay, over both kinds of instance.

## Instance lines (2026-12-14, the owner's log, archives and .bak, Aug 12 to Dec 14, merged and deduped) / A zone nobody is in runs its respawns slower (2026-12-16, fork #33)

- The module over the owner's Nov 3 and Nov 8 lines: 18 of 65 clocks with a minute or more out were first named within 10 s of the
  latest time. The 14 named before the earliest, all in instances #81, #87 and #88, were picks read as the instance (fixed the same
  day: "A pick or a step into the instance").

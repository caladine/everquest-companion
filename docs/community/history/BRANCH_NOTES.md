# BRANCH_NOTES.md history

Dated records moved out of docs/community/agent/BRANCH_NOTES.md on 2026-12-22 (owner-approved docs cleanup): finished branches' run logs, superseded measurements and closed items. Moved whole, not rewritten; each heading is the section they came from. The laws and current facts stay in BRANCH_NOTES.md, with a one-line pointer here where each record was.

## Gear: the progression plan and the Gear tab (was gear-progression-plan, gear-tab-improvements)

- Closed 2026-11-25: Coldain Crossbow "topping RANGE" was measured over the whole corpus with no era
  filter; its `{{Velious Era}}` banner hides it under Current era, and it is `Temporary` (below).
- Closed 2026-11-25: Oakwynd (GM-event bow, Does Not Exist banner) is `GearRow.unobtainable`, see
  "Unobtainable items" under the Best in slot tab below.

## Loot place: open world, Dungeon Crawl, raid (owner, 2026-12-15, branch `loot-raid-tag-1215`; requirements/loot-place.md) — built, not seen on screen

- MISLABELED BEFORE THE FIX (cannot be recalled): until then only the six classic zones were `raid`, so the Kunark raid
  instances went as `normal`. Counted 2026-12-15 by rebuilding the events from the live log (`parity --snapshots`,
  then `lootEventsInto` / `killEventsInto`) and matching the IDs against the installed build's sent state
  (`%APPDATA%/everquest-companion-test/wiki-observations.json` + `.delivered.txt`, the only profile that sent; last
  batch Dec 14 22:05 local; 8,804 of the log's 9,206 events matched): 1,388 reports, 1,063 loot and 325 kills, observedAt Dec 10 to 15 UTC.
  Karnor's Castle 304, Veeshan's Peak 404, Chardok 238, The Ruins of Sebilis 239, The Skyfire Mountains 150, Lake of
  Ill Omen 53. Not yet sent then: 228 more (Veeshan's Peak 190, Skyfire 38); they go as `raid` only if a build with
  the fix sends them. The wiki maintainer can find them by zone, `normal`, those dates, server `oggok`.

## World map: the Maps tab's landing view (2026-12-03/04; plans/2026-12-03-quest-map.md)

- The boot entry grew by 473 bytes (the two openers and their park slots in `appRouting.ts`); no map
  code is in it. The layers rework (2026-12-04) left it byte for byte the same (476,737 bytes, a build of
  the base against the branch).

## Voidlings (2026-12-08; requirements voidlings.md)

- Measured 2026-12-08 on the owner's log and archives (2026-08-17 to 2026-12-08): no `/loc` was ever typed within
  2 min of a voidling, so no spot has a pin yet. Zones and raids: Paineel (Master Yael, Ruins of Old Paineel),
  The Oasis of Marr (Innoruuk, Plane of Hate), The Feerrott (Cazic Thule, Plane of Fear), Nagafen's Lair (Lord
  Nagafen), Permafrost Keep (Lady Vox, Permafrost Caverns), Kedge Keep (instance only), The Field of Bone and The
  Dreadlands (Kunark day, no expedition yet: "There is no expedition currently available for you.").

## Class detection: what is not class evidence (2026-12-05, branch `malkil-audit-messages-1205`; requirements/class-detection.md)

- Measured: Malkil (RNG/WIZ/MAG) cast Ring of Lavastorm right after "You must be in a resting state to use
  the Port Ring." and 12 Druid circles; those alone opened a WIZ/MAG/DRU stretch after a RNG/WIZ/MAG /who.
  The owner (WAR/MNK/SHM) casts gates, rings and North Karana Portal; they made 4 stretches over-determined.

## Installer size and dependencies (was installer-size, deps-refresh)

- 2026-10-29 major bumps, one `deps-*` branch each: React 19 + MUI 7, Vite 8 + plugin-react 6 +
  electron-vite 6, ESLint 10 + react-hooks 7 + typescript-eslint 8.72, TypeScript 6,
  electron-store 11 + chokidar 5, Electron 45 + @types/node 24, koffi 3.

## Gaps tab (was gaps-tab, gaps-item-facts, gaps-all-characters, gaps-overlay)

- 2026-11-28: THE WARRENS KOBOLDS ON THE RATHE MOUNTAINS PAGE, traced. The owner's revision 200710 of
  `A kobold (Rathe Mountains)` (2026-11-11 08:56 UTC, from the app's Copy) carried every item of the 33
  Warrens `a kobold` loot lines of 2026-10-06, the four Warrens factions (Clan Kolbok -5; Heretics, High
  Guard of Erudin, Kerra Isle), the Warrens 0-2 gold and rates over 137 kills (19 Warrens + 118 Rathe).
  The store: the archived segment of the 2026-10-06 to 10-25 log (`companion-archive/*-20261006181034-*.segment.json`),
  joined into the served `loot`, `kills` and `gaps` snapshots by `main/logArchive/history.ts` (the archive
  switch on). Every one of those is keyed by NAME: loot (zone per line), kill factions (zone last seen),
  coin and kills (no zone). The loot was guarded at 00:08 local that night (`mobLoot.ts` zone test); on
  2026-11-28 a zone-titled row's kill factions keep to its zone (a pair left out leaves the blocks blank,
  never `* None`), its rates use the row's own death tally (whole and one zone, else unrated), its coin is
  left out (no block; engine keys coin by name only), and the row's served drop tally is used only when
  the row was named in one zone. The engine now keys them by zone too (next entry).

## Screenshot to wiki (was screenshot-to-wiki)

- `/echo` is not yet seen in any of the owner's logs; the bare-text line format is assumed. First
  live test: check the line appears.

## Quests tab (owner, 2026-12-01; requirements/quests.md; plans/2026-12-01-quests.md)

- Measured on the owner's log (2026-12-05): `parity` over the session slice credits Lord Grimrot as a pet
  kill (credit 1) because "Garer told you, 'Attacking a druid Master.'" (14:48:06) bound Garer and a
  summoned pet survives zone lines; the owner thought he needed /pet leader. `fold/tests/quest_kill_credit.rs`
  pins both rows over his scrubbed lines, and that without the tell nothing is credited but the loot still
  names the corpse.

## Quest overlay (plan D30; requirements/quests.md) — built 2026-12-02, seen in e2e screenshots only

- Measured 2026-12-02 (e2e fixture, one quest planned): the overlay window ~44 MB private / 14 MB
  JS heap, like the toast and con-card windows; the quest data and the evidence readers load in
  the MAIN window while it is open (the tab's own cost, paid once).

## The log between exports: `ownedLog` and the collection merge (2026-12-08, branch `log-readers-1208`; requirements collections.md, spell-sets.md, owned-items.md)

- Owner: "analyze all the stuff from my log, anything else we need to address?" The audit of his 2026-12-08 log found
  one misparse and three line families with no reader.

## Shared-logic bug hunt 2026-12-11: what changed (audits/2026-12-11-shared-logic-bug-hunt.md)

- 138 new rule steps on 90 pages; 121 hashes moved; redecide plus 18 pages judged again (Sonnet, ~47k tokens). Loss
  left one judged drop for the owner: Captain Nealith's Brother's Drolvarg Teeth prereq.
- B7 landed after (below); B3 measured and not landed.
- 66 new rule steps on 60 pages, 0 ids lost; redecide settled 39, 16 judged again (Sonnet, ~48k tokens). Judged drops
  accepted: Note for Janam's gate and danger (the page contradicts itself on Dubious and Indifferent), the no-faction
  gates of Crush the Undead and HEHE Meat, The Bridge's Sealed Letter read as the Sealed List.

## Open items with no feature area yet

- `tests/e2e/sky-inventory-autoload.e2e.mts` was red on `main_community` independent of any
  branch (2026-09-25, geometry "counts top was 280, now 336"); unknown on plain main.

## Test hygiene: what e2e checks (owner ruling 2026-11-27)

- combat-dashboard was red on `main_community` that day ("the You bar drills", "your pet sits on
  the line under you"): a row with avoided swings carries its "N% hit" badge inside the name span,
  so the spec's exact match on 'You' missed. Fixed in `petPrefSteps.mts` (each span's own text).

## Damage meters: whose scope, and what a row's DPS divides by (2026-11-17)

- Measured on the owner's log (2026-11-17 21:46:45, Cleric of Innoruuk): a group-mate's bow shot
  opened the fight 3 s before the owner's first hit; 7,247 damage was 426 DPS over the 17 s fight
  and is 518 over his own 14 s. A group-mate who shot and missed to the end keeps the full 17 s:
  a miss is a swing.

## Reading log: tabs, overlays and the no-logs screen follow the status (phase R3, plans/2026-11-19-reading-log-robustness.md)

- After review: Add to 'Still open': "A module that answered null after go-live (a 10 s timeout
  during the go-live burst) keeps its tab on 'The data engine is answering; this panel has no reply
  yet.' for a player who STAYS on the tab, until that module's next cursor. Reopening the tab now
  asks again. Making the tab ask by itself needs a force-refresh on the module store, which the
  owner ruling in useModule.ts (2026-08-26) says to raise first: this is that raise."
- After review: Add: "Owner decision wanted: may the module store get a bounded re-ask of a null
  reply (one more try a few seconds later, or a refresh the tab line calls once)? Without it the 'no
  reply yet' sentence can outlive its 'yet' for a player who never leaves the tab."
  (Answered 2026-12-05, "sure ask once more": built, "Reading log: one more ask after an empty reply".)
- After review: where_the_other_branch_meets_mine: unchanged for R4's files. None of these fixes
  touches engineClientHost.ts, logReadState.ts, shared/logReadReport.ts, main/logReadReport.ts,
  logReadStatus.ts, foldWait.ts, supervisor.ts or session.ts. In src/shared/logReadWords.ts the only
  change is inside overlayLabel (the new section below line 95): one condition and its comment; no
  existing table was touched.
- After review: No existing e2e check is made stale by these six commits: no test id, no sentence on
  a tab and no healthy-launch text changed. An overlay title during the first 15 s of a read is now
  'Reading log' with no number; no e2e spec was found asserting the number.

## Reading log: the read starts again by itself, with caps (phase R4, plans/2026-11-19-reading-log-robustness.md)

- Line budgets: engineClientHost.ts 411 of 440, supervisor.ts 399.
- After review: "Anyone adding a LogReadFacts literal": unchanged. LogReadProbe (the shared type)
  was NOT changed; answeredAt is a separate method on the probe, so no R3 file is touched.
- After review: where_the_other_branch_meets_mine, correction: src/main/logReadReport.ts recovery
  binding now has `look: (path, since) => { logProbe.look(path, since) }` and one more line
  `answeredAt: (path) => logProbe.answeredAt(path),`; buildLogReadReport's own
  `logProbe.look(logPath)` is unchanged. Nothing changed in engineClientHost.ts, attachTurn.ts,
  logReadWords.ts, shared/logReadReport.ts or logReadState.ts, so the go-live edge and every line
  number reported for those files stand.
- After review: Line counts: src/main/logReadRecovery.ts and readRetry.ts stay far under the
  ceiling; engineClientHost.ts and supervisor.ts untouched (411 and 399).

## Tradeskills section (fork #6, requirements/skills-tab.md, plans/2026-11-20-tradeskills-real-work.md) / A spell, a merchant or nothing: materials no recipe makes (2026-12-04, branch `tradeskill-sources-1204`; requirements/skills-tab.md)

- Measured 2026-12-04 (`tests/tradeskillWiki.test.mts` prints both lists): of 36 materials called
  Crafted with no recipe, 5 spell-made, 7 bought (Coldain Velium Temper, Cork, Empty Vial, High
  Quality Firing Sheet, Neriak Nectar, Small Brick of Adamantite, Small Piece of Ore), 3 dropped
  (Large and Small Brick of Velium, Small Piece of High Quality Ore), 21 keep the gap line; 18 after
  the parser fix below (Vodka, Dark Green Dye, Words of Wealth gained recipes): the 16 with no page,
  Etched Rune and Assembled Naginata.

## Tradeskills section (fork #6, requirements/skills-tab.md, plans/2026-11-20-tradeskills-real-work.md) / The item parser reads the recipes it dropped (2026-12-04, branch `tradeskill-sources-1204`; requirements/skills-tab.md)

- Data: re-parsed offline (DATA_REFRESH.md's rule, zero requests) from the main clone's item cache
  with the old and new parser side by side: a record's craft fields (`playerCrafted`, `craftedBy`,
  `craftedNote`) replaced only where the OLD parse reproduced the stored ones (all 74 did; no other
  field of any page moved). `data-diff`: 74 changed, 17 gained a recipe (the 8 Crystalline Silk
  pieces, Cured Silk Cloak, Halfling Stouters, Vodka, Blessed and Steel Guardian Arrows, Dark Green
  Dye, Words of Wealth, Greenmist Khukri Blade, Keg of Brells Blessed Stout), 57 existing recipes
  changed: 17 gained a container from an `In:` line, 44 yield names lost markup (`'''Apprentice
  Rune (Azia)` and `[[Meat Pie]]` cleaned, ` ` junk dropped on the Forged throwing weapons),
  Halas Heater and Small Brick of Ore gained their yields. Not read (nothing to read): Air Tight
  Box, Bag of Snake Parts, Crusader's Coffin, Jeweled Skull, Pack of Meat, Peacekeeper Staff.
- The 3 guide spellings were left unlinked here (the guides' name join is exact on purpose) and
  linked on 2026-12-05 by the owner's ruling, through an explicit alias table (next section).

## Bug hunt 2026-11-19: the rules its fixes left in force / Engine: combat crediting

- Housekeeping from this run: I used `git stash` once in the worktree to see a test fail without its
  fix and popped it at once. The stash list is shared with the main clone; the owner's two entries
  are intact.

## Bug hunt 2026-11-19: the rules its fixes left in force / Buffs

- Measured 2026-12-04, 5 days of the owner's log (400,000 lines): 574 unknown landings over 16
  spells, mostly group buffs (Valor 100, Spirit of Bih`Li 78, Symbol of Pinzarn 70, Resist Disease
  60, Shield of Lava 45); 53 replaced the owner's own row, the ones read all a group member's
  Quick Buff overwriting his buff.
- An allowlisted caster's landing drew only for a spell you had cast yourself (`named_landing`'s
  tiebreak reads the self-only ever-cast map); fixed 2026-12-04, the first named candidate stands.

## E2E suite speed (2026-11-27, branch `e2e-speed`)

- **Measured:** 73 specs in 581.6 s at 3-wide (59 min serial, ~14 min 4-wide before); leveling
  211.5 s to 28.5 s alone.

## Unit suite speed (2026-11-27, branch `unit-speed`)

- **Measured:** 10-wide 113/110/139 s before, 80/94/93 s after (8 pools; 96 s with the 4 kept);
  4-wide 181 s to 132 s; counts
  identical (7877 tests, 7873 pass, 4 skipped). The audit's 4 min was a busy machine (one baseline
  took 393 s while another job ran).

## Leveling guide (2026-11-28, branch `leveling-guide`; requirements/leveling-zones.md)

- **Kept loot a merchant bought is worth that sale** (2026-12-06, owner; found 2026-12-05 on a second
  player's log: 58,865 pp of merchant-sold loot counted as 625 pp, because only instant sales priced
  kept loot): B1's kept-loot bullet above. Measured on the live logs (all levels): the second player's
  kept 639 -> 49,551 pp over 67.0 active h (9.5 -> 740 pp/hr; 625 loots paired, 56,219 pp); the
  owner's 7,951 -> 22,057 pp over 30.3 h (262 -> 727 pp/hr). `dev-route.mts` prices over the whole
  history (`GuideLogInput.prices`), so a loot sold in a later piece keeps its sale.

## Engine state files: a journal beside each (2026-12-05, branch `engine-state-writes-1205`)

- **Measured** on copies of the owner's 99 MB log and profile (19.1 MB ledger, 4.0 MB overlay), the
  last 6.47 h of play replayed with a beat per second (`state_replay_tests.rs`, `#[ignore]`d, run by
  hand against copies; the header says how). Before: 285 whole writes, 2,286 MB, 354 MB/h; the
  writes held the ingest thread 4.9 s/h, per write beat p50 45 ms, p90 222 ms, max 683 ms. After:
  3.25 MB, 0.50 MB/h, of which 2.97 MB is the generation's first record (the restated bucket) and the
  rest 0.04 MB/h; 75 ms/h on the ingest thread, per write beat p50 1.1 ms, p90 3.8 ms, max 24 ms (the
  first record). Plus the fold-in: every attach that finds a journal writes both files whole on the
  writer thread (23 MB, 0.5-0.9 s), which is each launch and each character switch made a minute or
  more after the last attach (the generation's first record is at beat 60), not strictly once per
  launch. (Both the fold-in at attach and the restated first record are gone since
  `state-no-startup-rewrite-1205`, below.) The attach's read on the ingest thread grew 45-240 ms (fingerprint of the file + replay;
  the review measured up to 240 ms, my replay 30-45), and the old full write at beat 60 (~260 ms on
  the ingest thread) is gone.

## Engine state files: a journal beside each (2026-12-05, branch `engine-state-writes-1205`) / No rewrite at launch (2026-12-05, branch `state-no-startup-rewrite-1205`; audits/2026-12-05-state-file-options.md option b; requirements/engine-state-files.md)

- **Measured** (`state_launches_tests.rs state_two_launches`, run by hand on copies; four launches on
  the owner's dev profile copy and live log, Dec 01, 02, 03, 05, 26.5 h of play; medians of 5 per
  read, two runs each; this PC with the game running, about +-15%):

  | | before | after |
  | --- | ---: | ---: |
  | written per re-launch (attach + first write beat) | 25.3-26.1 MB | 74 B-4.0 KB |
  | written per hour of play, fold-ins included | 0.23 MB | 0.53 MB |
  | written in all, 4 launches and 26.5 h of play | 108.7 MB | 32.7 MB |
  | engine attach read (`StateDir::read`, ingest thread) | 380-429 ms | 359-398 ms |
  | of which the ledger journal's replay | 14-36 ms | 7-12 ms |
  | of which the disk's copy of the attached bucket (`OnDisk`) | - | 6-7 ms |
  | writer thread at attach (the fold-in) | 390-470 ms, 23 MB | none |
  | ingest held per write beat p50 / p90 / max | 0.8-3.3 / 3.6-4.7 / 15-28 ms | 0.9-3.4 / 3.7-4.4 / 13-30 ms |
  | first write beat held, re-launches | 20-28 ms (restatement) | 13-16 ms (diff) |
  | first write beat held, the first launch (restated in both) | 15-19 ms | 28-30 ms |
  | main's ledger read (resist card, worker, once a run) | 87 ms, the file alone | 120-128 ms, file + journal |
  | main's overlay read at launch (sync) | 33-43 ms | 28-43 ms |
  | read-back after the last launch, engine and app readers | byte for byte the whole write | byte for byte the whole write |

  Worse, and why it stands: play writes 0.23 to 0.53 MB an hour, because the fold-ins every launch
  did (23 MB each) now come in play when a journal passes its line (here two 4 MB overlay fold-ins
  in 26.5 h); in all, 108.7 to 32.7 MB. The resist card's read is +33-41 ms on a worker once a run:
  it must read the journal now that the file alone is sessions behind (bounded by the 4 MiB
  ceiling, about +70 ms at it). A first write beat that has to restate (the disk holds rows memory
  does not: after an archive, or this harness's first launch) is about +10 ms once, the diff tried
  first.

  The first launch on the copied profile restates the attached bucket in both: the copy was taken
  after the log's Dec 01, so the disk holds rows the replayed log has not reached, which a player's
  re-launch never does. After, that 2.1 MB restatement pushed the copy's 2.6 MB ledger journal past
  the 4 MiB line, so its first beat also folded the ledger in: 18.7 MB, against 25.3 MB before.

## Engine state files: a journal beside each (2026-12-05, branch `engine-state-writes-1205`) / Where new state code goes (engine factoring ratchet, 2026-12-05, branch `fix-rust-factoring-1205`)

The five engine merges of 2026-12-05 left `tests/rustFactoring.test.mts` red with 16 violations
(files past 440 code lines, functions past 110 lines or complexity 13): no branch ran it, since
none added or removed a file. Split with no behaviour change:

## Gaps save: only what changed (2026-12-05, branch `gaps-save-diet-1205`; audits/2026-12-05-resource-diet.md C4)

- **Measured** on the owner's data. Harness sources kept as text in
  `audits/2026-12-05-resource-diet/gaps-save-*.txt`. Setup: the engine's real `gaps` (with kill-faction
  proofs), `loot` and `kills` at every ten-minute mark with play over the last 30 MB of the 99 MB log,
  114 saves (about 19 h of play), replayed through the old and the new save:
  - Written: before, 114 whole writes, 201 MB, about 10.6 MB per hour of play. After, 3 whole writes
    (first save plus 2 fold-ins) and 108 records (p50 15 KB, p90 42 KB): 7.3 MB, about 0.4 MB per
    hour (-96%).
  - Per launch: unchanged, one whole write (about 2.1 MB) at the first save.
  - Correctness: all 114 read-backs byte-equal to the save.
  - Main-thread CPU per save (text encoding included; interleaved, 3 rounds): p50 5.9-7.9 ms to
    6.7-8.6, p90 8.4-10.8 to 10.1-12.2 (about +1 ms once per ten minutes).
  - Reading one saved character (1.66 MB file): 6.5 ms before. After: the same with no journal,
    14 ms at a quarter, 18 ms at half the file (the fold-in point, the worst case). The rare-cons
    reader re-reads the attached character once after each save, as before. The All characters read
    skips it (-6.5 ms per re-key).
  - Memory: main holds the last save's item texts for the attached character (about 2-3 MB).

## What each loadout has equipped (2026-12-18, branch `loadout-gear-1218`, fork #43; requirements/inventory.md)

- Stale days (round 3): a localStorage setting for every character; replaced by round 4's per-character setting, below.

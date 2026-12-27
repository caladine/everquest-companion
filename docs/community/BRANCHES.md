# Branches: the retired record, and the known reds

**Every branch in this file is retired as of 2026-10-26** (owner: "lets keep the old branches, merge
everything into main_community ... make sure main community is the new primary branch"). Each one was merged
into `main_community`, then given a `RETIRED.md` note. They are kept, locally and on `origin`, for their
history: never deleted, committed to or merged again (RULES.md rule 9). Work goes on a short-lived branch off
`main_community` (rules 1 and 3).

To find where a feature's code came from, `git log --merges --grep="Merge branch '<branch>'"
main_community`, or read the retired branch itself. What was asked for is in `requirements/`, how it works
now in `agent/areas/`. The long description each branch had here, with its dated changes, is
`git show 84778f9bf:docs/community/BRANCHES.md`.

What stays live in this file is the section **Known reds on main_community**, which the gate reads.

## Known reds on main_community

Failures that are not regressions, so the gate can tell a new red from an old one:

- **Unit and engine: none** since 2026-11-27 (`scripts/community/known-reds.txt` is empty and
  `known-reds.sh` passes only on a green suite).
- **E2e: none** since 2026-11-28 (run before a release, not by the scoped gate). `engine-boots` and
  `sky-cleanup` can flake under parallel load and pass alone; the runner retries each failed spec alone and
  reports it as flaky.
- The flakes, unit, engine and e2e, are listed in `agent/WORKFLOW.md`, Gate ("Known unit flake", "Known engine
  flake", "Known e2e reds/flakes"): re-run one alone before calling it red.

A data top-up is not finished until the data-pinned tests are re-measured against it: wiki typos are corrected
on the wiki and read back by a second delta run, and the fact pins, floors and census tests move in the same
work branch as the data (`agent/DATA_REFRESH.md`).

## The old recipe

Until 2026-10-26 `main_community` was rebuilt by merging the branches below onto `main`, in the order of the
tables' "Order" column. `scripts/community/rebuild-main-community.sh`, which did it, now refuses to run.

## What each branch was for

The upstream pull requests listed here are left as they are on `jmoyers/everquest-companion`.

### Ours, never closing, never a PR

| Order | Branch | What it was |
|---|---|---|
| 1 | `main_community_rules` | `docs/community/`, the rebuild script, the front page of the time, the root `CLAUDE.md` hook, the dev launcher and its `start-companion` skill |
| 2 | `local-data-refresh` | The re-scraped wiki data (`items.json`, `mobs.json`, `spells.json`, `posky.json`, `classes.json` and the rest), its icons and re-measured tests |
| 3 | `community_release_rules` | RELEASING.md and `publish-release.sh`: publishing a build on the fork's Releases page |
| 28 | `catch_all` | Small fixes to the original's own code that belonged to no feature branch, one commit per fix (74 numbered fixes; its asks: `requirements/catch_all.md`) |
| last | `test-neutering` | The TEST build's identity (own appId and settings, telemetry dark, updater guarded) and the `0.1.0-test.N` version bumps |

### Ours, offered to the creator as pull requests

| Order | Branch | PR | What it was |
|---|---|---|---|
| 4 | `wiki-scraper-fixes` | [#84](https://github.com/jmoyers/everquest-companion/pull/84) (issue #83) | Bug fixes to the wiki scrapers and shared page parsers, one polite wiki client, offline re-parse, `data-diff.mts` and `validate-data.mts` |
| 7 | `gear-tab-improvements` | [#31](https://github.com/jmoyers/everquest-companion/pull/31) | Gear tab: drop sources, scores, numeric search, a wish column, resizable columns, the +0..+10 slider, a Zones picker |
| 8 | `gear-progression-plan` | [#36](https://github.com/jmoyers/everquest-companion/pull/36) | Recommended tab: a level route with exp zones and gear targets; the planner's scoring |
| 11 | `map-improvements` | [#35](https://github.com/jmoyers/everquest-companion/pull/35) | Maps: zone links, mob pins, hover cards, wish highlights, the zone graph and port table, Where to level |
| 12 | `fix-ds-ever-struck` | [#61](https://github.com/jmoyers/everquest-companion/pull/61) | A damage-shield tick is not a strike (ally pets lost their credit) |
| 13 | `fix-roster-overrides-ever-struck` | [#80](https://github.com/jmoyers/everquest-companion/pull/80) (issue [#60](https://github.com/jmoyers/everquest-companion/issues/60)) | A group member you struck is still a group member |
| 14 | `fix-self-dot-ticks` | [#81](https://github.com/jmoyers/everquest-companion/pull/81) | `You have taken N damage from <spell> by <mob>.` is a DoT tick on the player |
| 15 | `fix-reward-chest-loot` | [#82](https://github.com/jmoyers/everquest-companion/pull/82) | Loot from a Dungeon Crawl's `Reward Chest`; the sale price of auto-sold loot |
| 16 | `fix-alert-banner-captures` | [#78](https://github.com/jmoyers/everquest-companion/pull/78) (issue #53) | An alert's `{captures}` resolve in the on-screen text |
| 17 | `fix-sky-turnin-undo` | [#76](https://github.com/jmoyers/everquest-companion/pull/76) (issue #72) | Sky tab: take back a turn-in the log detected, reset turn-ins, the Ready tab's class filter |
| 18 | `fix-proc-debuffs` | [#77](https://github.com/jmoyers/everquest-companion/pull/77) (issue #69) | A debuff your weapon or item procs reaches the debuff tracker, behind a switch |
| 19 | `fix-spells-us-column-shift` | [#88](https://github.com/jmoyers/everquest-companion/pull/88) (issue [#87](https://github.com/jmoyers/everquest-companion/issues/87)) | Read `spells_us.txt` with or without the column the 2026-10-13 patch inserted |
| none | `fix-media-devices` | [#79](https://github.com/jmoyers/everquest-companion/pull/79) (issue #58) | The upstream copy of `catch_all`'s fix: no listener on audio devices |

### Ours, finished, no PR opened

| Order | Branch | What it was |
|---|---|---|
| 5 | `scrape-delta-tool` | `scripts/scrape-delta.mts`: re-fetch only the wiki pages that changed; the wiki request ledger; the data pack compare |
| 6 | `item-icons-pack` | Item icons from the wiki's GitHub data pack first, the wiki next |
| 9 | `wish-reason-picker` | The Wish list's reason line is a picker |
| 10 | `item-hover-cards` | Item names hover with the item card; list-row icons; the batched `items:marks` store |
| 20 | `respawn-first-sight` | A respawn is measured from death to first sighting |
| 21 | `timers-clear-all` | The Timers tab's Clear all; a typed respawn time is kept |
| 22 | `roster-who-classes` | A roster member carries the classes a `/who` row stated |
| 23 | `con-card-standing` | The con card shows the con colour and faction standing (upstream issue #75) |
| 24 | `coin-and-deaths` | Coin received and deaths in the Leveling tab's range stats |
| 25 | `zone-history` | Maps' Your best zones; coin, AA and motes per hour by zone |
| 26 | `overlay-reset` | "Reset overlay positions" in the Overlay menu |
| 27 | `map-waypoints` | Copy a `/waypoint`; the Map pins overlay |
| 29 | `character-slot-sockets` | The Character tab's socket board, the base of the next one |
| 30 | `exaltation-clarity` | Exaltations: merged socket row, cleanup advice, the whole-board optimizer, donors you cannot use marked |
| 31 | `spell-upgrades` | The Spells area: spellbook, Loadout tab, mote tier slider, buff stats, stacking rules, the group's buff set |
| 32 | `faction-tab` | The Factions tab, from `/outputfile faction` |
| 33 | `slayer-tab` | The Slayer tab, now Achievements: every achievement, the Slayer zone plan, No faction hits |
| 34 | `unlocks-tab` | The Unlocks tab: race, class and deity unlocks, and "on the way to" chips |
| 35 | `quest-wiki-links` | Quest names link to the wiki |
| 36 | `log-archive` | Summarize and archive log (upstream issue #37; `docs/plans/log-archive/`) |
| 37 | `fix-combat-reading-log` | The Combat tab no longer says "Reading log…" on every visit |
| 38 | `fix-engine-read-latency` | Engine reads are answered on arrival |
| 39 | `perf-main-stall` | The first Gear visit no longer stalls the main process |
| 40 | `perf-tab-switch` | Faster tab switches: kept answers, memoized rows, one date formatter |
| 41 | `bazaar-tab` | The Bazaar tab: what trade chat asks and offers, the watchlist and its alerts |
| 42 | `loot-sort-headers` | The Loot table sorts by its column headers |
| 43 | `buff-conflicts` | A Buff conflicts section on the Buffs tab |
| 44 | `gaps-tab` | The Wiki Gaps tab: names in the log the wiki data lacks |
| 45 | `gaps-item-facts` | Copy wiki page carries forage zones and tradeskills from the log |
| 46 | `gaps-all-characters` | The Gaps tab across every character |
| 47 | `gaps-overlay` | The Wiki Gaps overlay |
| 48 | `screenshot-to-wiki` | A pasted item, spell or mob window read on the player's PC into the wiki page |
| 49 | `sidebar-groups` | The left menu's groups |
| 50 | `auto-update-toggle` | Preferences: "Update automatically" |
| 51 | `sky-quest-overlay` | The Sky quest overlay and "Favorite all shown" |
| 56 | `deps-refresh` | Small and security dependency updates, npm and Rust |
| 57 | `installer-size` | React, MUI and Emotion out of the packaged dependencies: a smaller installer |
| 63 | `meter-pet-split` | Damage meters' third pet layout, "With its owner" |

### Third-party, adopted

One branch per adopted upstream PR, holding the PR's own commits. The vetting record is the PR's row in
[ADOPTIONS.md](ADOPTIONS.md).

| Order | Branch | Upstream PR | What it was |
|---|---|---|---|
| 52 | `community/pr-16-setup-node` | [#16](https://github.com/jmoyers/everquest-companion/pull/16) | CI: `actions/setup-node` 7.0.0 |
| 53 | `community/pr-59-actions-cache` | [#59](https://github.com/jmoyers/everquest-companion/pull/59) | CI: `actions/cache` 6.1.0 |
| 54 | `community/pr-65-deploy-pages` | [#65](https://github.com/jmoyers/everquest-companion/pull/65) | CI: `actions/deploy-pages` 5.0.1 |
| 55 | `community/pr-70-npm-minor-patch` | [#70](https://github.com/jmoyers/everquest-companion/pull/70) | Twelve of dependabot's fourteen npm bumps |
| 58 | `community/pr-23-bundled-images-win32` | [#23](https://github.com/jmoyers/everquest-companion/pull/23) | Tests only: `win32.isAbsolute` in one assertion |
| 59 | `community/pr-63-bonus-exp` | [#63](https://github.com/jmoyers/everquest-companion/pull/63) | `You gain experience (with a bonus)!` is an experience line |
| 60 | `community/pr-68-week-clears` | [#68](https://github.com/jmoyers/everquest-companion/pull/68) | Bosses, week view: a manual "base tier cleared" mark |
| 61 | `community/pr-47-hide-raid-targets` | [#47](https://github.com/jmoyers/everquest-companion/pull/47) | Bosses: hide a target from the Raid Targets roster |
| 62 | `community/pr-67-self-meter-name` | [#67](https://github.com/jmoyers/everquest-companion/pull/67) | Damage meters can show you as `<Character> (You)` |

### Not in the recipe

| Branch | Why |
|---|---|
| `main` | Still live: a frozen copy of the original repo's `main` (RULES.md, rule 2) |
| `main_community` | Was the product of the recipe; since 2026-10-26 the trunk (rule 1) |
| `local_combined_temp` | An earlier combined branch, superseded. Retired. |

# Comparing versions' speed: the perfTour benchmark (2026-12-06)

The owner (2026-12-06): "I need a BEFORE and AFTER stats for the last 5 versions of the app ... click to see how long it takes
to load ... We need to compare RELEASE mode performance on each."

**Status:** both slowdowns it found are fixed (2026-12-06): tabs' chunks are fetched at idle and a loaded chunk skips the
Suspense fallback (`lazyTab.tsx`), and the Sky turn-in match looks quests up by giver. Nothing here is open except
what "Not explained" lists. This page is kept for the method and for figures to compare against.

## What it found

- From 0.1.60 to 0.1.64 the log and engine changes did not slow the app: the fold of a 104.8 MB log (1,210,787 events) took
  9.0 to 9.8 s in every version, and idle cost under 1.2% of one core with no file written.
- React 19 keeps a Suspense fallback on screen for at least 300 ms once it has shown it, however fast the chunk loads. Lazy
  tabs therefore cost 300 ms on every first visit until the fix.
- An update whose engine captures a new module reads the whole archive again once: about 2 minutes of a second engine on the
  first launch after it.
- Not explained, both small: Maps +76 ms on a first visit and Pets +64 ms, trunk against 0.1.64; renderer memory after the
  tour 756 MB against 681.

## Figures to compare against

On the owner's PC, hidden release build, trunk `a9f9f4cc1`, median of three launches and half the range.

| What | Figure |
| --- | --- |
| Main window bridge | 712 ±119 ms |
| Engine serving | 10,994 ±2,932 ms (best 10,609). A launch that uses the checkpoint is far faster: areas/performance.md |
| Overview ready after the engine serves, with the turn-in fix | 0.6 s (11.6 to 12.0 before) |
| The same from launch | 2.0 to 2.3 s (13 s before) |
| CPU, launch to settled, with the fix | renderer 3.4 s, main 4.8 s (27.7 s before) |
| All first visits together, with the fix | 5.5 s (14.5 before): Combat 46 ms, Skills 24, Alerts 45, Loot 177, Gear 320, Sky 135, Quests 104 |
| The 52 second visits every version has | 2,455 ±41 ms |
| Engine memory, peak / idle | 428 / 421 MB |
| Main / all renderers / all processes, idle after the tour | 313 / 756 / 1,717 MB |
| Idle CPU, all app processes | 1.04 ±0.33% of a core |

Second visit to each tab or sub-tab, click to ready, ms, by testid (before the 2026-12-12 work on Raid Targets, Pets, Loot,
Factions and Quests, requirements/performance-leftovers.md): nav-combat 22±1; nav-loot 57±15; nav-bazaar 67±12; nav-gaps 151±8; nav-buffs 48±3; nav-leveling 64±4; leveling-tab-guide 153±5; leveling-tab-stats 52±1; nav-skills 17±1; nav-aa 34±1; aa-tab-general 18±1; aa-tab-archetype 17±1; aa-tab-class 14±2; aa-tab-special 11±1; aa-tab-summary 16±1; nav-mobs 37±3; nav-gear 79±5; tab-bis 147±4; tab-plan 35±4; tab-planner 43±2; tab-voidMotes 23±2; tab-character 54±3; tab-wishlist 19±0; tab-gear 70±1; nav-maps 135±6; maps-tab-map 72±3; maps-tab-advice 28±2; maps-tab-guide 4±1; maps-tab-world 48±1; nav-tradeskills 47±2; nav-collections 85±3; collections-chapter:The Plane of Sky 21±1; collections-chapter:The Planes of Hate and Fear: Iksar 7±1; collections-chapter:Kunark Class Armor 14±1; collections-chapter:Class Epic Weapons 8±0; collections-chapter:The Planes of Hate and Fear 23±1; nav-pets 386±5; pets-section-facts 18±1; pets-section-exalt 22±1; pets-section-gear 34±1; nav-bosses 45±3; nav-slayer 46±1; nav-unlocks 105±0; nav-posky 99±2; posky-tab-ready 15±1; posky-tab-targets 16±1; posky-tab-cleanup 18±1; posky-tab-classes 8±1; posky-tab-ignored 3±0; posky-tab-quests 82±4; nav-quests 85±1; plan 14±1; back to list 31±2; quest page 24±1; nav-spells 72±7; tab-spellUpgrades 27±1; tab-spellLines 24±2; tab-spells 73±2; nav-factions 86±4; nav-alerts 36±2; nav-macros 26±1; macros-tab-library 8±2; macros-tab-reference 15±1; macros-tab-characters 23±3; nav-overlays 32±1; nav-timers 19±2; nav-overview 26±3.

A tab more than 10% slower than its figure, and beyond the ± of both runs, is worth a look. First look for a state that starts
empty on each mount, or a derivation not kept in `lib/kept.ts`.

## How it was measured (re-runnable)

**What is compared.** The tags `community-0.1.60` to `community-0.1.64` and `main_community` at
`a9f9f4cc1` (2026-12-06 01:36, "after"), each built right before its runs. Each is built as it ships: `npm run build`
(electron-vite, production main, preload and renderer into the tree's own `out/`) and the release engine
(`cargo build --release -p engined`). Nothing is installed; the owner's installed app and dev app are not touched.

**The instrument** is `tests/e2e/perfTour.mts` (a diagnostic, not a spec: `run-all.mts` never picks it
up), with `perfTourBuild.mts` (the builds), `perfTourSteps.mts` (the clicks and the ready rule) and
`perfTourReport.mts` (the tables). It reuses the e2e harness: `launchApp` (now able to launch another
checkout's build: `entry`, `engineBin`, `extraArgs`), `treeCounters` and `watchWrites`
(`resourceProbeSignals.mts`, the 2026-12-05 resource probe's).

One launch:

1. A staged install (a scratch folder): copies of the owner's client files the app reads
   (`spells_us.txt`, `spells_us_str.txt`, `dbstr_us.txt`, `Resources/Collection*.txt`, the four
   `<Name>_<server>-*` `/outputfile` dumps, both `<Name>_<server>_LO*.ini`, `maps/`), and a `Logs`
   folder replaced before every launch by a fresh copy of a pristine snapshot: the live
   `eqlog_<Name>_<server>.txt` and its `companion-archive/` (4 archived logs, 4 segments, 13 months of
   history together). The originals were only read.
2. The snapshot's live log is cut to 104,791,969 bytes, just under the 100 MiB auto-archive limit
   (`AUTO_ARCHIVE_BYTES`, the same in every version), by dropping its last 14 minutes (861 lines). At
   104.87 MB the first launch with Keep log history on archives the log (it did in a trial: 105 MB read,
   gzipped and moved, main at 28% of a core during the idle stretch), a one-off that is not daily use.
3. The segments are stamped as written by the version under test (`producedBy`, `extrasTriedBy`,
   `learnedTriedBy`). The owner's carry 0.1.64, and any other version refolds every segment with a second
   engine at launch (`refreshLackingHistories`, once per update). Stamped, every version meets the archive
   as it does from its second launch on. A version that captures a module the segments lack still
   refreshes them (after: `questReads`, `npcTalk`); for it one warm-up launch (`run --warmup after`) keeps
   the refreshed Logs as `pristine-logs-after`, which its measured launches copy instead. The report counts
   launches where a refresh still ran (none).
4. A fresh userData holding one setting, Keep log history on (`logArchive.enabled`), as the owner runs.
   Uploads start off (no `wiki-observations.json`); checked after every launch.
5. The version is launched hidden (`EQ_E2E=1`: no window takes the screen, no single-instance lock, no
   sound-pack download) from its tree ROOT, as `electron-vite preview` and the installed `app.asar` are,
   so `app.getVersion()` answers the tag's version. (A launch of the bare `out-e2e/main/index.js` file,
   the e2e suite's way, answers Electron's own version; with the archive on, that refolded the whole
   archive at every launch.) The updater never runs unpackaged. Network is blocked three ways:
   `--proxy-server` to a dead port for Chromium, the proxy variables for Node, and main's `fetch`
   replaced by a stub that records and refuses (zero attempts recorded in every launch).
6. Timeline on the harness clock from just before the launch: first window, the main window's bridge,
   the engine process start (the engine's own uptime), `fold landed` (engine), `data-server serving`
   (main), and **Overview ready**: the Overview has content, no loading state and no DOM change for
   300 ms. Beside it the engine's own scan time and peak working set, and the startup profile.
7. 10 s to settle, then **the tour**, twice: every row of the version's own left nav (Preferences and the
   GitHub link are not tabs), then for each the first tab bar in the main column (area tabs, Maps, Leveling,
   AA, Pets sections, Collections chapters, Sky, Spells, Macros...), then the Quests pages (Plan and back, a
   quest page and back). A click is timed inside the page from `element.click()` to the last DOM change
   before 300 ms of quiet with no loading state (indeterminate progressbar, skeleton, a `*-loading` or
   `*-hydrating` testid, the engine launch banner, the log-read notes, "Reading log"), capped at 30 s.
   Stops are keyed by testid, so a renamed label still matches; a click that changed nothing (an era tab
   not open yet) is listed as a no-op.
8. **Idle**, 120 s, nothing touched: CPU seconds, working set and I/O bytes written per process (main,
   renderers, GPU, utility, engine; every process descends from this launch's main), files written in
   userData and the install (`fs.watch`).

Versions run interleaved, the order rotated each round (round 1: 0.1.60 first, round 2: 0.1.61 first,
...), three rounds, so drift (the game, other helpers' runs) lands on all of them. A cell is the median
and ± half the range of the three.

Re-run (Node 24 on `PATH`, from a worktree of this repo; the tags in their own worktrees with a
`node_modules` junction):

```sh
W=C:/git/everquest-companion/.claude/worktrees
git worktree add --detach $W/perf-tag-0.1.64 community-0.1.64      # one per tag,
git worktree add --detach $W/perf-after main_community             # one for the trunk; junction each
node --import tsx tests/e2e/perfTour.mts build --target-dir $W/perf-tour-target \
  --trees "$W/perf-after,$W/perf-tag-0.1.64,..."                    # --reuse-engine keeps a built engine
# only for a version whose launch refreshes the archive (the run counts archiveRefresh):
node --import tsx tests/e2e/perfTour.mts run --warmup after --versions "after=$W/perf-after" \
  --install $W/perf-tour-data/install --logs $W/perf-tour-data/pristine-logs --out <scratch> --idle 150
node --import tsx tests/e2e/perfTour.mts run --out $W/perf-tour-data/results --runs 3 --idle 120 \
  --install $W/perf-tour-data/install --logs $W/perf-tour-data/pristine-logs \
  --versions "0.1.64=$W/perf-tag-0.1.64,after=$W/perf-after,..."
node --import tsx tests/e2e/perfTour.mts report --out $W/perf-tour-data/results --after after \
  --base 0.1.64,0.1.60 --md report.md
```

A results folder can be resumed: a launch whose JSON exists is skipped. Afterwards delete the tag
worktrees (junction first, RULES.md rule 18), the staged install and the results.

**What it does not show.** The windows are hidden, so no frame is drawn and the GPU is not measured
("window shown" is the first window and the main window's bridge). Every launch starts from a fresh
userData: no stored state files, turn-ins or settings beyond the one switch, so first-launch work is in
every version's numbers and a change that only touches existing state (no rewrite at launch) cannot show.
No live lines are appended: play costs (the state journal, the meters) are the 2026-12-05 resource diet's.
Only the owner's main log is staged (the owner's other characters' small logs are not).

**Traps met on the way** (each cost a run):

- One cargo target dir reused by the trees one after another does not work: the older tags linked the
  newer tree's `protocol` and `eqlog` and failed to compile. One fresh target dir per tree, deleted after
  (WORKFLOW.md, "Never share a CARGO_TARGET_DIR").
- The e2e file launch's `app.getVersion()` (Electron's version) made every launch refresh the archive.
- A live log over 100 MiB is archived by the first launch with the archive on.
- An arrow function as an object literal's property inside `page.evaluate` is named through tsx's
  `__name` and throws in the page (the fold-cost probe returned nothing until it was rewritten).

# Performance review, 2026-10-20 (first pass)

The owner reported that every tab click took 500 ms or more. **Everything ranked here is built, measured and refused, or carried
into a later page.** Code comments cite its item numbers ("perf review 2026-10-20 #1"), so the numbers stay. Current figures:
[areas/performance.md](../agent/areas/performance.md). Later passes: [the engine's fold](2026-11-06-fold-hot-paths.md),
[the whole app](2026-11-06-whole-app-review.md), [part by part](2026-12-03-efficiency-review.md).

## The items, by number

| # | Finding | What became of it |
| --- | --- | --- |
| 1 | The always-mounted feeds (met names, celebrations) kept `loot`, `kills`, `consider` and `progression` read on every tab: about 7.4 MB again per kill | The engine's `met` module (`met.rs`, `shared/metNames.ts`) serves the names and the roster's kill records: about 15 KB per kill |
| 2 | Whole snapshots instead of slices (gaps carried 535 KB of kill-faction sample lines) | The samples are their own module, read when a detail opens (`gapKillFactionSamples.ts`). Loot sends append frames (plans/2026-11-21-loot-append-frames.md) |
| 3 | One engine connection, served in order | Each module's last answer is kept until its cursor moves. A second connection was measured and not built, below |
| 4 | Every window polled combat once a second or more | `combatPoll.ts`: one read a second per window in a fight, on the trailing edge; every 10 s when settled; none when hidden |
| 5 | Overlay windows have no shared module store | Refused: no overlay window reads a module twice; the duplication is across processes |
| 6 | Derivations that belong in the engine | Not done, low gain: each now runs once a session, 15 to 35 ms on a first visit |
| 7 | Tabs rebuild on every visit | `lib/kept.ts`, and `lib/characterEpoch.ts` for state that loads after mount. Do not keep tabs mounted: a hidden tab stays subscribed |
| 8 | Data weight: items, mobs and quests inlined | Lazy tabs and data files read on first use (areas/performance.md) |
| 9 | Idle wakeups | The engine's nap backs off; clocks run only with something to time. Kept on purpose: `livePerfProbe` (0.075% of a core, the feedback timeline needs it) and the presence worker (0.06 to 0.16%; backing off would slow the overlays) |
| 10 | Every overlay window loaded all kinds' code | Lazy per kind |

Second pass #2 in a code comment is item 1's engine module; #3 is the buffs diagnostics moved to their own `messageOverlay` module
(buffs snapshot 995 KB to 27 KB).

## Measured and refused: a second engine connection

A small ask sent at the same moment as a freshly built `loot` read waits 48.5 ms (median) on the same connection and 12.5 ms on a
second. The 12.5 ms is the engine's one ingest thread building `loot`, so serving asks side by side buys nothing. Main also parses
every connection's frames on its one thread, so the app would save about 5 to 15 ms per collided read. Collisions are rare since
item 1, and health checks have their own connection (`engineHealth.ts`). Look again only if a meter is seen to stall.

## Rules worth keeping

- The dev server is about 2.2 times slower than a build on every tab: never judge speed on it. The owner plays on
  `start_companion.ps1 -Prod`.
- MUI's styling dominates a list's redraw. What is left on a repeat visit is drawing, not data: about 700 tooltips on Character,
  four renders a visit on Factions.
- `gearOwnership` is not held for the window, because that would change the "read at" time a player sees (asked of the owner).

## How to measure again

- Tab switches: `tests/e2e/perfTour.mts` ([the version benchmark](2026-12-06-version-benchmark.md)). Settled means the last DOM
  change of the burst the click starts; long tasks are the `longtask` entries after it. The hidden window must read as visible
  (background throttling off).
- Module reads: time `eq.getModuleSnapshot` from the page for the round trip; for the engine, `snapshot_build_costs`,
  `met_cursor_moves` and `one_connection_in_order` in `engine/crates/engined/tests/read_path_bench.rs` on a log copy.
- Idle CPU: `TotalProcessorTime` per process over 60 s with a quiet log.
- Derivations and bundle sizes: the scripts in [2026-10-26-perf-bench.md](2026-10-26-perf-bench.md).

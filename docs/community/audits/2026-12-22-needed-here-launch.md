# Needed here on by default: what it costs at launch and on zoning (2026-12-22)

The owner turned the Overview's "Needed here" card on for fresh installs (Q29, commit `8e378ee85`). On
a fresh install the Overview is the first screen, so the card's quest data (about 5 MB of JSON), the
plan graph, the quest evidence modules, the zone pack and the achievements book now load at launch.
RULES.md rule 22: no feature may slow the launch. This page measures it, card on against card off,
and records the fix.

## Answer

- **First paint: no cost.** The card is a live card, so it is not mounted while the Overview hydrates
  (`overviewBlocks`); the Overview's first content shows at the same time either way.
- **Overview ready: it cost about 0.6 s, now about 0.1 s.** From the engine serving to the Overview
  ready (no DOM change for 300 ms, no loading state): card off 424 ms, card on 1,005 ms before the fix,
  521 ms after (medians of 9 to 14 launches). The main window was blocked by long tasks for 344 ms of
  that stretch with the card on before, 82 ms after, 66 ms with it off. Over the brief's thresholds
  (50 ms to paint, 100 ms to interactive) before; within noise of card-off after.
- **The fix** (`overviewWidgets.tsx`, `NeededHereWidget`): the card's lazy chunk, and with it every
  data load, starts once the window has had one fully quiet idle period (40 ms or more of a 50 ms idle
  slot) after hydration ends, at most 3 s later. Until then it shows the same "Reading what your plans
  need here..." line the chunk's Suspense fallback already showed. The card's content arrives about
  0.1 s later than before (1,320 ms after serving before, 1,446 ms after: the medians).
- **Not reduced: the work itself.** The card still costs the renderer about 1 to 2 s of CPU and about
  20 MB of JS heap (renderer working set about 30 MB) once it loads; it only no longer lands on the
  Overview's first ready. Main: no measurable difference in CPU or memory. Idle: none (renderer 3 to 5%
  of one core, main 2 to 4%, card on or off).
- **Zone change, card on:** the card names the new zone and has settled about 0.5 s after the line is
  written (median 495 ms before the fix, 628 ms after; the code path is unchanged and the spread was 365
  to 1,494 ms on a loaded machine). Over the 5 s after the line, the card adds about 0.2 s of renderer
  CPU and 30 to 80 ms of long tasks (one task of 150 to 250 ms is the zoning itself, card off too). No
  visible stall.

## The numbers

Medians, with every launch in brackets (ms unless named). "before" is `main_community` at `bca11947b`,
"after" this branch; "off" is the same builds seeded with the card off. Three batches (baseline, after,
and one interleaved batch of before, after and off); the machine was shared with other helpers' builds,
so serving times range 12 to 44 s and single launches are noisy. Compare medians.

| | card off | card on, before | card on, after |
| --- | --- | --- | --- |
| First Overview content (launch to any content) | 1,034 | 1,365 | n/a (unchanged path) |
| Serving to Overview ready | 424 [284 to 1,638, n=14] | 1,005 [238 to 1,526, n=9] | 521 [30 to 1,677, n=9] |
| Long tasks, serving to Overview ready | 66 [0 to 540] | 344 [111 to 601] | 82 [0 to 813] |
| Card content ready, after serving | | 1,320 [790 to 1,923] | 1,446 [1,050 to 3,265] |
| Renderer JS heap at settled (MB), batch 1 | 117 | 141 | |
| Renderer working set at settled (MB), batch 1 | 574 | 607 | |
| Zone change: card answered | | 495 [365 to 1,342] | 628 [395 to 1,494] |
| Zone change: renderer CPU over 5 s (s), final batch | 1.19 | 1.22 | 0.63 |

## How it was measured (re-runnable)

The instrument is the version benchmark's `tests/e2e/perfTour.mts` (audits/2026-12-06-version-benchmark.md),
extended for this check: `--store <label=file>` seeds a label's store (one tree runs as two labels),
`--passes 0` skips the tab tour, `--zone-line "<text>"` appends a stamped line to the live log after the
settle and times the card's answer, and every launch records `marks` (first content, hydration's end,
the card shown and ready) and the memory at settled. Release builds (`perfTour.mts build --reuse-engine`
with the main clone's `engined.exe` copied in; the branch changes no engine input).

- Install: a scratch folder with copies of the owner's client files (`spells_us.txt`,
  `spells_us_str.txt`, `dbstr_us.txt`, `eqstr_us.txt`, `Resources/Collection*.txt`, the Drywrought
  `/outputfile` dumps including Achievements, both `LO*.ini`), no `maps/`.
- Log: a copy of the owner's 68.5 MB `eqlog_Drywrought_oggok.before-language-strip-2026-10-17.bak` as
  the live log, no archive (a fresh install has none). Read only; the copy is replaced every launch.
- Fresh profile: card on is `{"schemaVersion":15}` (the store a fresh install writes: the default
  layout); card off adds `overviewLayout`, the default with `here` off. (perfTour's usual seed has no
  `schemaVersion`, so migration 14 to 15 would turn the card off: use `--store` for any card-on run.)
- Zone line: `You have entered Crushbone.` (the log's last zone is Butcherblock Mountains).

```sh
W=C:/git/everquest-companion/.claude/worktrees/<branch>
node --import tsx tests/e2e/perfTour.mts build --trees "$W" --target-dir <scratch>/target --reuse-engine
node --import tsx tests/e2e/perfTour.mts run --out <scratch>/results --runs 5 --idle 30 --settle 10 --passes 0 \
  --install <scratch>/install --logs <scratch>/pristine-logs --versions "on=$W,off=$W" \
  --store "on=<scratch>/on.json,off=<scratch>/off.json" --zone-line "You have entered Crushbone."
```

Pass `--versions` Windows paths (`C:/...`): Git Bash converts only the first `/c/...` in an argument.

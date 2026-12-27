# Resource diet: CPU, GPU and disk beside the game (2026-12-05)

The owner: "lets reduce CPU, GPU, and SSD/HDD usage as much as possible without losing performance or functionality please".

**Status:** the big costs are fixed (the cursor overlay's window, the spinner, the log lines in every combat answer, the engine's
state files, the Gaps save). Left: C2 and C5 below, and C3, which needs the owner's word.

## What the app costs

- The whole app used 17 to 25% of one core (1 to 1.6% of a 16-thread PC) and 0.24% of the GPU while the owner played; EverQuest
  used 86% of a core and 5% of the GPU. That is from before the fixes.
- By process, over 4 minutes of play, % of one core (dev build, so windows read high): main window 8.9, main 6.6, GPU process 3.3,
  cursor overlay 1.8, engine 1.4, each other overlay 0 to 2.2.
- From main to the windows in a busy minute: combat answers 12 to 15 MB, module reads 3 to 5 MB, everything else under 20 KB.
- Disk, the app's own part: the attached character's Gaps save (now about 0.4 MB an hour), progress file 2 MB an hour, Local Storage
  under 1 MB, shader caches about 1 MB a launch.

## Items, by number

- **C1, the cursor overlay** (built): the shape follows in a window its own size, moved by main, capped at the player's moves per
  second. Figures: `shared/cursorRingFollow.ts`.
- **C2, open (M): the Overview's DPS curve reads the whole fight timeline every second** (`useOverviewCombat.ts`), up to 8,000
  events or about 200 KB in a long fight, to draw a binned curve. An engine option that serves the binned series would make it a
  few KB.
- **C3, owner's word needed (S): the Buffs tab's "unknown duration" bars** lay out and paint every frame while the tab shows. A
  still bar would cost nothing; the caption already says it.
- **C4, the Gaps save** (built): the first save after attach writes the whole file, later ones append what changed
  (areas/engine-and-log.md). About 19 hours of play: 201 MB to 7.3 MB.
- **C5, open (S to M): the overlay meter asks for 30 recent fights every second**, 6.9 KB of a 14.2 KB answer, though they are read
  only when the picker opens. Asking for one until then halves the answer, but the picker would open on a list one poll old.
- **Not worth it, measured:** turning off the GPU shader cache saves 1 MB a launch and rebuilds every shader at each start; the
  presence watcher and hover sampler are 0.1 to 0.3% of a core.

## Reading the counters

- A process's "I/O write bytes" (`WriteTransferCount`, Task Manager) counts files, pipes and sockets. Main's 122 MB an hour was
  about 20 MB of files and 100 MB of answers to overlay windows; the GPU process's 33 MB was drawing commands. Judge disk by the
  files' own times and sizes.
- `fs.watch` on Windows also fires when a file is only read. Check the file's time before calling it a write.
- **The GPU process's CPU in the hidden harness means nothing** (96 to 101% of a core): the test launch has no frame limit, so
  anything that turns draws thousands of frames a second. Compare style recalculations and paints per second.
- `--trace` and `--main-profile` add their own cost to the phase they run in.

## Measure again

- The app, idle then busy, on a copy of a log: `node --import tsx tests/e2e/resourceProbe.mts --log "<EQ>/Logs/eqlog_<Name>_<server>.txt"
  --out <file>` (Node 24, `ELECTRON_RUN_AS_NODE` unset). It replays the log's busiest 60 s with nine overlays open. Production build,
  % of one core, idle / busy: main window 0.3 to 0.5 / 11.9 to 15.7 (before the spinner fix, which took its style recalculations
  from 43 to 57 a second to 2.3); main 1.5 to 1.9 / 2.1 to 3.1; engine 0.1 to 0.3 / 2.2.
- The cursor overlay alone: `node --import tsx tests/e2e/cursorRingProbe.mts [--crosshair] [--out <file>]`.
- The Gaps save: `2026-12-05-resource-diet/gaps-save-replay.rs.txt` (an ignored test for the knowledge crate, `--release`) writes the
  engine's states at every ten-minute mark of a log. Then run over them `gaps-save-replay.mts.txt` (MB written, read back),
  `gaps-save-cpu.mts.txt` (main's CPU per save, about +1 ms) and `gaps-save-readtime.mts.txt` (6.5 ms, at most 18 with a full
  journal). Each file's header says how.
- The running app, read only: `Win32_Process` CPU and I/O counters and `\GPU Engine(*)\Utilization Percentage` per process, beside a
  one-second log of `GetCursorPos` to see what follows the mouse.

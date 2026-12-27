# Chunked replay — main never blocks, and a bench that proves it

Written 2026-08-04 by the integrator (Fable). **Only §2 is still in force.** The replay that §0 and §1 are about left the main process
when the fold moved to the engine ([data-server.md](data-server.md)), and the bench of §3 (`npm run bench:replay`) is gone from
`package.json`; the ledger it wrote is `.bench/replay.jsonl`, local only.

## 0. The problem, measured

Startup replay folds the whole character log through the module pipeline
synchronously on the main process: 8.5–10 s blocked for ~1.23 M events
(perf-startup.json, two independent boots). While main is blocked, every
main-thread consumer starves: IPC, timers, the presence watcher's records,
and — until 70436d5 removed it — a system-wide mouse hook. Removing the hook
treated the symptom; the disease is the block itself.

## 1. The lesson of the chunking rule

Give a slice of work a time budget, never a number of events: the cost of an event varies tenfold between quiet lines and dense combat,
so a count bounds nothing. The target was no block over 50 ms on the main process, the same line the performance panel calls "warn".

## 2. Always-on block instrumentation

The perf HUD's lag probe currently runs only while the HUD is enabled. Split
the concern: during startup (appReady → replayDone), a lightweight probe
ALWAYS runs (500 ms self-drift interval, unref'd) and its result —
`maxBlockMs`, `blocksOver50Ms` — is written into perf-startup.json beside the
phases. Cost is one timer for a few seconds; the launch you wish you had
profiled is always the one that happened. The HUD's live probe is unchanged.

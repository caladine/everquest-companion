# The engine's fold: what costs, and how to measure it

Everything per log line: read, parse, fold. Four passes on 2026-11-06 took the whole fold of a 68.5 MB log (824,509 events) from
14.5 s to 4.2 s with a byte-identical event stream and equal module snapshots. Two items are left, both small.
[areas/performance.md](../agent/areas/performance.md) has the current launch figures.

## Measure

```
cd engine && cargo build --release -p parity
engine/target/release/parity.exe <copy of a log named eqlog_<Name>_<server>.<slice>.txt> --stages
```

- It times the split, the parse, the serialize and the full fold, then folds again with a stopwatch around every module (its
  "attribution pass"). Watch the attribution; the stage lines above it are the parse.
- Last figures (idle PC, 68 MB): fold 4,212 to 4,220 ms (16.2 MB/s); parse 870 to 926; combat 1,707 to 1,716; buffs 441;
  resist 394; respawn 184; detectors 51. With other builds running everything is 1.3 to 1.5 times higher, so measure alone,
  two or three runs back to back.
- **Prove the answer did not change:** `parity <log>` (the event stream, byte identity) and `parity <log> --snapshots` (every
  module, deep equality), before and after, on two logs. Only `meta.ms`, the fold's own clock, may differ.
- To look inside a module, add temporary stopwatches and never commit them.

## What was dear, so it does not come back

- **Work on every line for an answer that rarely changes.** The buffs hygiene sweep (3.1 s) and the combat roster pull (1.6 s)
  now look at a counter of what they read (`versioned.rs`, `RosterSource::revision()`) and skip.
- **Regexes with lazy groups.** The line split, the stamp, melee and miss lines are byte scans (`parse/mod.rs`, `melee.rs`,
  `miss.rs`), each held to the old regex by a test over the corner cases. The other classifiers' needles are looked for in one
  pass per line (`needles.rs`).
- **An owned string before the first decision.** Lines, names and modifiers are borrowed; the processing log's text is built only
  while recording (`log_lazy`).
- **String kinds.** Match `ev.kind_of()`, never `ev.kind()` as text.

## Tried and dropped

- **Fat LTO with one codegen unit:** no difference outside noise in three paired runs, and the engine build went from 31 s to
  1 min 46 s.
- A reused `CaptureLocations` for the melee regex: the search is the cost, not the allocation.
- Moving the message overlay's cursor only when a count changed: kept answers were served with a stale `updatedAt`.

## Left

- The parser still writes the JSON text of every event, which only the parity tool reads (80 to 250 ms per 68 MB). Writing it on
  demand would touch the tool's byte-identity check.
- The damage shield and typed spell lines are still regexes.

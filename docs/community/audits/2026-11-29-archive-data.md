# Merging archived logs: what adds up and what does not (2026-11-29)

Owner: "fix this,k and anything else that's being dumb about averged data from the archive..." (earlier: "averages (summaries/totals)").
Measured by joining the owner's three archived segments and live log with `mergeModule()` (`src/shared/logArchive/mergeRules.ts`). Ten of
the twelve findings are fixed. The numbers are named in the requirements.

## Left as it is, with the reason

- **#11 Learned buff durations** show the newest stretch's summary only (`mergeBuffStats.ts`). Medians do not add; it needs a histogram of
  durations from the engine (agent/areas/spells.md, "Buff durations"). The count shown is honest, but not the lifetime's.
- **#12 Gaps `seen` per domain** is the larger side, not the union (`mergeGaps.ts`). No screen reads it. A union needs names the fold does not
  serve, and a sum counts a name in three logs three times.

## The rules the fixes set

- **A merge never trims.** One log's row caps (20,000 loot, 40,000 kills and exp, 1,000 respawn mobs) are not for the union of all logs. The
  coin cap alone had cut 54% of all-time platinum, half the platinum per hour, 210 of 446 level curves and 6% of active time (#1 to #7).
- **"Since" and "capped" are per group of columns** (`progressionFloors.ts`). One floor for all of them clipped exp by where coin began (#3 to #5).
- **Respawn evidence (#8):** the join is a union. Kills and samples add, gaps keep 50 per mob, and the agreed gap is read again over the joined
  gaps, never as a mean of means.
- **Faction evidence (#9):** the live log is read back to the export's own place (`slice.ts readLinesBefore`). The archives' ledgers count only
  behind a whole live read. Reading 60 MB back takes about 160 ms.
- **An estimate carries its own sample count (#10).** The HP estimate's median is one side's, so the line names `hpFights`, not the summed fights.

Checked and fine: loot rows, kills and bosses, levels and AA, hand-ins, crafting, bazaar prices, gaps rows, the bucket and faction files.
Segments and the live log do not overlap, and the `backed-up` twin is never shown.

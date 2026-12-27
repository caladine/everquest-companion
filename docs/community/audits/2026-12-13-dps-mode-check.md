# DPS check against EQLogParser's rules (2026-12-13)

What our meters' DPS should differ by from EQLogParser's, and how to check again. Measured on the owner's live log, Dec 11 to 13: 437 fights,
1,160 rows, 171 fights with "You + pet". No difference over 3% was unexplained. The figures are after both changes of that day (a fight's length
covers every damage line its rows count; the Fight clock starts and ends with the attacks on the mob). The meter's rules:
[areas/combat.md](../agent/areas/combat.md).

## Left for the owner

- **Opening second:** lines in a fight's first second, before the line that opened it, by an attacker not yet known (a mate's pet, a pet not yet known
  as yours), are in no fight. 5 rows in the log; the worst, e75 Kartik, misses 1,595 of 6,910.
- **Grouping:** EQLogParser joins same-named mobs within 30 s of each other in one row. We keep a fight for each pull.

## The tables a new run is compared with

| Fight headline, against raid SDPS (437 fights) | |
| --- | --- |
| Raw, within 1% / 3% / 10% | 46 / 215 / 412 |
| Within 1% after the known differences B, C and A are taken out | 431 |
| Damage totals within 1% | 433 |

| After B, C, A: within 1% | n | Fits | Damage totals within 1% |
| --- | --- | --- | --- |
| Fight DPS per row | 1,160 | 1,140 | 1,151 |
| Fight "You + pet" | 171 | 164 | 168 |
| Active DPS per row | 1,160 | 1,135 | 1,151 |
| Active "You + pet" | 171 | 163 | 163 |

| Over 3% because of E (clock edges) | |
| --- | --- |
| Fight headline / Fight rows / Fight "You + pet" / Active rows | 1 / 6 / 1 / 13 |

These must hold in every fight:

- The Fight rows add up to the headline, nested and separate, to 1e-9.
- Fight "You + pet" is your total plus your pets' over the fight's clock, and equals the sum of the separate rows.
- Active equals the meter from before the DPS mode (`fb1d7fb9e`), in all three layouts. Both's Active figures equal it too.
- Live at the fight's last second equals the closed fight.
- No row's own clock is longer than the Fight clock.
- A pet that dies mid-fight keeps its total and its Active DPS while its Fight DPS falls.

A pet named after the fight moves to its owner's row, so its row id changes. Compare by log name.

## Why the numbers differ, on purpose

| Letter | What | Size |
| --- | --- | --- |
| C | EQLogParser counts each run as `end - begin + 1`; ours is last minus first, at least 1 s (the owner's ruling for Fight) | the cause of most: median -3% on a fight, -50% on a 1 s fight, -25% on 3 s |
| B | EQLogParser drops silences over 6 s; ours keeps the whole span (Fight) and own first to last (Active) | usually 0; up to +700% on two 1 s runs 24 s apart |
| A | Active "You + pet" adds two rates on two clocks; EQLogParser divides the sum by one joined clock. Fight never adds rates | 44 of 171 fights; median -2%, worst -67% |
| E | Clock edges: misses before the first damage line; a swing at the next mob booked into a fight still open | few |

Counting landed damage alone was tried for the Fight clock and refused: a runed mob absorbed the opening swings for 17 s, and five rows then had a Fight
DPS above their Active DPS. EQLogParser counts misses too.

## How the check works

- Ours: the `parity --snapshots` fights, run through the meter's own code from `src` (Everyone scope; pets nested, separate and grouped).
- The reference, `scripts/community/dpsCheckRef.mts`, was written from EQLogParser's source (github.com/kauffman12/EQLogParser at 4da0c2ca), read and
  never run. It reads the log lines itself. Its rules:
  - A row is one mob name's engagement. A new row starts after a gap over 30 s (`FightProjection.EngagementGapS`), or after a later line follows
    its slain line. Hits and misses aimed at the mob both count (`FightSummarySource.AddDamage`).
  - A player's span in a row is their first to last fact on it (`StatsUtil.UpdateTimeSegments`).
  - Spans 6 s or less apart join (`TimeRange.cs`, `Offset = 6`), and each run counts `end - begin + 1`.
  - DPS is the total over the player's own time; SDPS the total over the time of all the chosen rows. "+Pets" uses the joined spans of player and pets.
- Who is a player and whose pet a pet is come from our engine's rows: EQ Legends' log does not support EQLogParser's way of learning it.
- "Same window" compares inside our fight's first to last damage second. "Whole rows" compares EQLogParser's own rows and shows the grouping
  difference: on a log of solo pulls of same-named mobs only 199 of 377 match.
- Damage-over-time ticks with no caster (`X has taken N damage by Spell.`) are nobody's on either side.

## How to re-run

```
cd engine && cargo build --release -p parity && cd ..
node --import tsx scripts/community/dps-check.mts --out <scratch dir> <copy of eqlog_<Name>_<server>.txt>
```

- Node 24 (`C:/Users/<user>/AppData/Roaming/nvm/v24.19.0/node.exe`). About 1.5 minutes for three days
  with the default 20 live folds (`--live 0` skips them). Defaults: fights of the log's last three days,
  fold from a day before; `--from`, `--to`, `--fold-from` take `YYYY-MM-DD`; `--baseline <ref>` is the
  meter Active must equal (default `fb1d7fb9e`, the last commit before the DPS mode); `--parity <exe>`
  another engine build (to compare before and after an engine change). `.log.gz` archives are read too.
- Writes only into `--out`: the fold slice and cut files (copies of the log: keep them out of the repo),
  `results.json` and `report.md`. Exit 1 on a broken invariant or an `UNEXPLAINED` difference.
- Compare `report.md` with the tables above. What to look at: a new cause, a drop in "After B, C, A" or "Damage totals", or any breach.
- Files: `dps-check.mts` (CLI), `dpsCheckRef.mts` (reference), `dpsCheckOurs.mts` (fold and meter,
  invariants), `dpsCheckCompare.mts` (factors and causes), `dpsCheckLive.mts` (cut folds),
  `dpsCheckReport.mts`.

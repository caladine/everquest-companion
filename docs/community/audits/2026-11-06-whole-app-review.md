# Whole-app efficiency review, 2026-11-06

The owner asked for every part of the code to be read for inefficiencies ("review all the code, EVERYWHERE"). Six reviewers read
the engine, the parser, main, the renderer and the shared code. **All of the top 20 is built or refused; what is left is at the
end.** Code comments cite the numbers ("whole-app review 2026-11-06, #18"), so they stay. How to measure the fold, and its
figures: [2026-11-06-fold-hot-paths.md](2026-11-06-fold-hot-paths.md).

## The top 20

| # | Finding | Now |
| --- | --- | --- |
| 1 | `electron-store` reads and parses the whole file on every `get` | A copy in memory (`storeCache.ts`): 0.70 to 0.026 ms a read |
| 2 | The first con card parsed 32 MB of resist tables on main | A worker sends the text in 512 KB pieces and main parses one per turn (`jsonChunks.ts`), warmed 10 s after the read. Trap: posting the parsed table back cost main more (223 ms) than parsing it (108 ms) |
| 3 | Maps drew up to 600 rows | Windowed rows. The row buttons stay visible: the owner did not approve hover-only |
| 4 | Loot folded the ledger about 12 times a mount | Kept folds; a slice of All is the ledger itself (`lootSlice.ts`) |
| 5 | The Buffs durations table and its 1 s clock redrew the whole tab | Windowed per class; the clock is inside the active section |
| 6 | The EverQuest folder was looked up again on every call | Remembered for five seconds, dropped by `invalidateEqDiscovery` |
| 7 | `combat.live` built the whole combat snapshot each beat | `CombatEngine::live_rows` |
| 8 | No LTO in the engine | Measured and dropped |
| 9 | Event kinds matched as text | `kind_of()` |
| 10, 11 | respawn and resist built strings on every line | Borrowed |
| 12, 13 | Per-state keys and rain-spell keys built per hit | Built once a line |
| 14, 15 | The miss line's three regexes, and about 30 text searches per line | Byte scans |
| 16 | The JSON text of every event | Faster writer; writing it on demand is open |
| 17 | The spell database load compared every message with every spell | 500 to 15 ms |
| 18 | One memo over every Gaps input | One per domain (`gapDerive.ts`) |
| 19 | Every newly met name cleared the era cache | `eraVersion()` moves only for a name an era verdict can read (`metInLog.ts`) |
| 20 | Text built for the processing log while nobody records | Lazy |

## Left

- The combat snapshot goes from typed values to a `Value` to text. Typed output would skip a step.
- Every all-characters Gaps push joins and sorts everything again. It cannot be joined in parts: `mergeGaps` gives a different
  answer in a different order once its caps are reached.
- Character draws about 700 tooltips a render. Mounting them on hover was looked at and refused
  ([the 2026-12-03 review](2026-12-03-efficiency-review.md), "Refused").
- The settings writes at attach are not joined into one; each `setProgress` copies the whole progress store.
- Grow with play and have no cap: combo's observations, the buffs module's samples, the resist module's level and caster
  indexes. Read in 2026-11, no cost measured.

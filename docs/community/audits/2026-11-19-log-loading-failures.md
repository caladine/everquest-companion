# Log loading: every way it can fail (2026-11-19)

Made for fork issue #9 and the owner's question: "if the log was missing, locked, or too large, would our code handle those and other
crazy potential failure situations". Read from the code, then argued against by a second model; nothing was run.

At the time 88 situations were traced and about one in five was handled. Phases R1 to R4 and parts of R5 and R7 of
[the plan](../plans/2026-11-19-reading-log-robustness.md) were built after it. The tables say what happens **now** (2026-12-27: the plan, the
area file and the code read; nothing run). The rules in force are in [areas/reading-log.md](../agent/areas/reading-log.md).
Do not build protection for an open row without a player's report (owner, 2026-11-20: "lets no go wild").

What best explained the report itself: a reply over the old 8 MiB message limit (loot first, on a log of some hundred MB) ended the app's one
connection at every launch. Fixed; a best guess, not proven from the reporter's PC.

## Handled

| Situation | What happens |
| --- | --- |
| No log at all, or `/log` typed later | the no-logs screen; a look every 2 s attaches the first log |
| The saved log is gone, another exists | the newest log is read; a renamed character starts with empty progress, because progress is kept by name and server |
| The log is missing, held without sharing, or access is denied at the start | says so, says what to try, and reads again when the file can be opened |
| The log is a folder, or a link | folders are not listed; links are |
| The Logs folder cannot be listed but the log can be read | the tabs stay; the no-logs screen shows only with no character |
| An empty log, or one emptied while followed | read from the start; history in memory stays |
| A log trimmed at the head while followed | the tail finds the last lines it read and goes on after them, so nothing counts twice |
| A log deleted and made again while followed | the new file is read from its start |
| The game folder's drive drops out and comes back | a folder that was good in this run is kept and checked again |
| Damaged bytes, zero bytes, a byte-order mark, mixed line ends | at most one line lost at each damaged spot |
| A log in which no line parses at all (UTF-16) | "The app read 238.4 MB of ... and recognised no lines." |
| A very large log | read in pieces with no size limit. About 5 to 16 MB a second in 2026-11; today's rates are in [areas/performance.md](../agent/areas/performance.md) |
| A reply too large | one request fails, the connection stays |
| The app's connection to the engine fails | reopened under the same client; the log is not read again |
| The engine is slow to answer | left alone while the app's own connection heard it within 20 s |
| The reader stops after go-live | noticed by the 30 s check, asked again, then read again once (not twice in 30 minutes) |
| The engine reads another log than the one asked for (two fast switches) | the log's name is echoed and compared |
| The engine program is missing, will not start, or is from another version | a card with its own words and Try again |
| Settings cannot be saved during a character switch | the log is read all the same |
| Two copies of the app | the same build raises its window; other channels have their own settings and engine |
| Quit or crash during a read | the engine closes when its input closes, so none is left behind |

## Still open

What each needs, and why it waits, is in [the plan](../plans/2026-11-19-reading-log-robustness.md) under the phase named here, or under "Deferred, with the reason".

| Situation | What the player gets | Where it stands |
| --- | --- | --- |
| The engine reaches ready and then dies, every time (out of memory, a security program) | the catch-up bar starts again and again, no card | R5, the death cap |
| A missing engine file that antivirus gives back | only Try again finds it | R5 |
| An engine that needs more than 10 s to announce itself | ended and started again, for ever | R5, the longer wait |
| Loopback refused by a firewall, or no free local ports | general engine words | R5, own words |
| Logging was never turned on, or the game runs from another folder | yesterday's numbers, no word | R6 |
| The log's drive hangs instead of failing | the health answer asks the disk for the log's time, so a healthy engine can be ended | R7; experiment 10 |
| The log is deleted or cut and made again **during** the first read | the lines written before go-live are lost: `FileTail::open` starts at the smaller of its mark and the file's size | R7 |
| A line that makes the parser panic | the read ends, says so, is tried once more, and stops at the same line at each launch | deferred; experiment 14 |
| One line of many megabytes (a binary file named like a log) | kept in memory and searched again and again; slow, then empty tabs | deferred |
| The log is replaced by a file as long or longer, with no moment where the name is gone | the tail keeps following the old file | known hole, stated in `eqlog/src/tail.rs` |
| The reader is stuck while the engine still answers | numbers stop, "not answering" | deferred |
| A log name with a second underscore (`eqlog_Name_server_old.txt`) | listed as `Name` (`logs.rs split_log_name`), read as `Name_server` (`ingest.rs character_of`), so the player's own lines are not theirs | id dup-main-engine-6 in [the later hunt](2026-11-27-bug-hunt-and-duplicates.md) |
| A log in another language whose time stamps still parse | empty or half filled tabs, no word | never planned; by the audit, not re-checked |
| The clock goes back in the middle of a fight | that fight is one long one or many short ones | [open items](../plans/2026-10-28-open-items.md) |
| Folder names that are not ASCII, or paths over 260 characters | not known | experiment 11 |
| Sleep in the middle of a read | by the code it goes on | experiment 3 |
| Two channels archiving at the same time | not known: both use the same folder and journal | experiment 16 |

The experiment numbers are the plan's.

## Reading a player's screenshot

- "Read so far" that climbs and starts again: the engine dies or is ended during the read. `errors.log` has `EngineExited` or `EngineUnhealthy`.
- "Engine said" with `os error 32`: another program holds the log; `os error 5`: access denied; `os error 2`: not there.
- "Engine said" with `PANICKED`: a line the parser cannot take. Ask for the lines around "Read so far".
- Loot shows rows while Combat waits: one slow panel, not the log. `slow-reads.log` in the app's data folder names it.

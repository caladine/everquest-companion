# Reading log: failure handling

From fork issue #9 ("My app is stuck at Reading log... for the past couple of days") and the owner:
"The main point is we don't want to have our users confused what is wrong." The asks are in
[fix-combat-reading-log.md](../requirements/fix-combat-reading-log.md), the rules in force in
[areas/reading-log.md](../agent/areas/reading-log.md), and the 88 situations traced in
[the audit](../audits/2026-11-19-log-loading-failures.md).

## Status

| Phase | What | State |
| --- | --- | --- |
| R1 | No reply size, slow reply or socket fault ends the connection for good | built |
| R2 | One status, pushed to every window, with a Try line and a Try again button | built |
| R3 | Tabs, overlays, the title-bar dot and the no-logs screen follow the status | built |
| R4 | The read starts again by itself when a fact changes, with caps | built |
| R5 | The engine process: no blind kill, no blind relaunch loop, right words | step 1 built (no blind kill); the rest waits for a user report |
| R6 | The log has gone quiet, or the game runs from another folder | waits for a user report |
| R7 | Engine side: health never touches the disk, a file changed during the first read | two small steps built; the rest waits |

**Do not build the waiting phases without a report.** Owner, 2026-11-20: "you can do further log protection and
error checking sure, but lets no go wild, lets let the user respond".

The read checkpoint, first deferred here, is built: [2026-12-05-engine-checkpoint.md](2026-12-05-engine-checkpoint.md).
Windows get only new loot rows: [2026-11-21-loot-append-frames.md](2026-11-21-loot-append-frames.md).

## Rules the design keeps

- A player is never left guessing. A screen that is stuck, empty or stale says why in plain words and, where the
  app can know it, what to try. A silent wait and a wrong reason are both defects.
- One source of truth for what is said.
- Recovery never loops blindly: anything that retries has a cap or needs a changed fact.
- No full path, Windows user name, chat line or token reaches the screen.

## Defaults taken on the owner's questions

None of these was confirmed by the owner. Any can be changed.

| Question | Default in the app | Why |
| --- | --- | --- |
| How large may one engine message be? | Main reads up to 64 MiB, a window is handed up to 32 MiB | 32 to 64 MiB still lets the archive work, and the archive is the cure. One send of 36 MB to one window took 0.8 to 0.9 s, so 64 MiB is not for windows |
| May a failed read start again by itself? | Yes, in three capped cases (areas/reading-log.md, "Reading again by itself") | A short antivirus or backup lock is the likely case, and it used to cost the whole session |
| May the watchdog leave an engine alone when two probes fail but the app's own connection heard it in the last 20 s? | Yes: no cap during the read, 6 in a row once live | Ending a working engine costs the whole read. Once live, an engine that takes no new connection is broken for the windows |
| Stop pointing new engines at a log after 3 deaths on it? (not built) | Stop, say so, offer Try again | A loop that reads a multi-GB log for ever hides the cause |
| Say "no new log lines" without proof? (not built) | Yes, one quiet line, once per log per session, with Dismiss | The only cover for "they never turned logs on" until experiment 7 |
| May the health answer give the log time its reader last took? (not built) | Yes, under a second old | A stat that hangs on a dead share gets a healthy engine ended. It changes "fresh on every answer" in rulings 18 and 21 |

Two smaller things the owner has not confirmed: a meter overlay's title may carry the status label (`tests/overlayLockedSelector.test.mts`
once said a meter shows no tail at all), and the old paragraph on the no-logs screen is gone because it gave the logging
advice for a missing folder too.

## Waiting: R5, the engine process

1. **Ask once more on a quiet log.** Built 2026-11-22 after the owner's own install ended a working engine four times on a busy PC:
   with nothing heard in 20 s the watchdog asks once on the app's own connection, and a connect timeout lets waiting I/O in first.
   Never seen working on a really starved PC.
2. **Death cap.** At 3 deaths before live, or 3 after live inside 30 minutes, send no attach; a new wait `engineCycling` with Try again
   clears the count. Count from the supervisor's cause, include the watchdog's own kills (to the player it is the same loop), leave out a
   deliberate stop. Its short label must fit 22 characters and its Try line must say "this window".
3. **Say it while it happens:** "The data engine has been restarted 2 times while reading your log." under the bar.
4. **A missing engine file is looked for again every 30 s.** Today only the button does it. A launch that fails while it is being wired must
   not leave the supervisor waiting for ever.
5. **A longer announce wait:** 10, then 30, then 60 s, and never less than twice the last one that worked. With the whole app starved, 10 s
   failed 13 of 13 times; 30 and 60 are untested.
6. **Own words** for refused loopback connections (a firewall or security program on 127.0.0.1), for a PC that cannot open a local socket, and
   for a protocol mismatch (reinstall).

## Waiting: R6, the quiet log

- Say only what the app can stand behind, and only while the read is live. Before 60 s of silence say nothing. Never attach or switch by
  itself (owner ruling 2026-08-21).
- **Another folder:** the game's exe path is already on the foreground record (`presenceProtocol.ts isEqWindow`). When its folder differs from
  the app's and holds character logs, offer a "Read logs from there" button. A game run as administrator gives an empty path, so this never fires there.
- **Log gone or held:** main's own probe says missing or unreadable.
- **Maybe off:** EverQuest in front for 10 minutes in all since the last line, the file's size unchanged, no other log growing. "If you are
  playing, type /log on in game, or check the EverQuest folder in Preferences."
- Traps found when the design was attacked: log growth during the first read looks like "the app is not reading", and an attach from here
  would restart the read for ever. Growth that moves no module (lines the parser does not know) looks quiet, so the file size decides.
- Do not state "Logging is off" from `eqclient.ini` before experiment 7. The game may write it only at camp or exit, so an old TRUE would hide a `/log off`.

## Waiting: R7, the engine side

Built: a dropped fight gives its timeline's memory back, and the reader takes a character name from a log name with more than one
underscore (`ingest.rs character_of`, split at the last one). The engine's log list still splits at the first (`logs.rs split_log_name`;
dup-main-engine-6 in [the later hunt](../audits/2026-11-27-bug-hunt-and-duplicates.md)). Not built:

- `world.rs health()` still asks the disk for the log's time on every answer. On a dropped share that call hangs and a healthy engine is ended.
  Copy the stamp the reader last took instead.
- A log replaced or cut during the first read loses lines. Before landing, compare the path's size with the checkpoint and end the read when it is
  smaller; then `FileTail::open` may keep `At(at)` instead of `at.min(size)`. Taking the clamp off alone would read a cut log twice.
- The first read's file handle can keep a deleted or archived log pinned.
- Pin with a Rust test that a reply writes `id` before its payload: `messageIdOf` reads it from the head of an oversize line.

## Deferred, with the reason

- **Paging loot and the fight list,** and the engine refusing a reply the app cannot read: a protocol change, and every reader must move to windows.
- **A bound on a module joined with archived history.** The 32 MiB limit counts the engine's reply only. After archiving, a window was handed
  36.6 million characters, the size the app had just refused to show. Cutting to the newest rows would change the Loot tab's totals and drop rates.
- **Moving an oversized log aside without a summary.** Above 64 MiB of loot reply the archive refuses after 50 to 65 s, and nothing in the app can shrink that log.
- **A cap on rows in the selected fight** (`views.rs build_view`): the only shape that makes the meter's reply huge, and not reachable in ordinary
  play. If it is built, merge same-named rows only past about 2,000 sources: pet nesting and drill-down read the rows by id.
- **Asking again for a meter reply once refused.** Its fight may be small again. A timed ask would keep the one ingest thread busy; clear the
  block when the combat world moves.
- **Main's synchronous file calls** (folder discovery, `switchNudge.ts`): on a dropped share they can freeze the window. Wide; needs experiment 10.
- **Skipping a line that panics** instead of ending the read: the module may be half changed, so it trades a stopped read for wrong numbers. Needs experiment 14.
- **A cap on one line's length:** it touches the end-of-last-line mark the tail tests are built on.
- **A log replaced after live by one of the same size or longer,** when no poll sees it shrink: the tail reads on from its old place (`eqlog/src/tail.rs`,
  "Truncation and rotation"). A log with its head trimmed off is followed correctly now. One cut to nothing starts again at zero, and the archive relies on that.
- **An engine whose reader is stuck while health says live:** cannot be told from a slow reply. The engine would have to say when its reader last turned.
- A panic can quote log text: a panic hook that prints file and line only.
- Two copies of the app on different channels, both archiving; a game folder found without the exe path; the tray's last-line time.

## Known and accepted

- A band screenshot from a tab other than Overview or Combat has no Last error, Engine said or Version row.
- When a read ends the band says "stopped before the end" and corrects itself a moment later. A screen reader may say both.
- The getting-large note has no dismiss.
- After the window's own 5 connection tries nothing reconnects it until the status changes, the character is switched or the app restarts.
- A combat panel that needs more than 15 s to build is never served. It is called slow, not dead.
- Loot, Gaps and the archive ask again for a reply main refused as too large, so above 64 MiB that character's Gaps save is never written.
- Forcing one module to load again is not built: `useModule.ts` records the owner's ruling that wanting to is a design signal to raise.

## Measured on a real machine (2026-11-19)

The figures are in [MEASURED.md](../agent/MEASURED.md), "The engine against a large log". Method: the owner's PC (16 cores, 64 GB),
synthetic logs up to 2 GB and a private copy of the owner's 99 MB log; a second model ran each main measurement again. The PC was busy, so an order of
magnitude stands and a 20 percent difference does not.

What else it showed:

- **What best explains the report.** Slow answers on a large log do not: a real-shaped 2 GB log serves the meter in milliseconds. The old
  8 MiB limit on one message does: past it the connection ended at every launch, and loot or the archive's fight list gets there (near 33,000 fights).
- **The cost of a big reply is the hand-over to a window,** not the engine or main's parse: at 12.8 MiB 45 ms, 35 to 48 ms, and 255 to 280 ms.
- **The meter waits 2 s, a module 10 s.** The meter's read once queued 0.7 to 1.3 s behind a big loot reply at go-live, so a slower PC can show one "Reading log..." frame.
- **At the owner's loot density** (10.5 KB of reply per MB of log) the 32 and 64 MiB limits fall near 3.2 and 6.4 GB of log. On a shape 11 times denser, 311 and 622 MB.
- **A starved engine** (its slow health answers: MEASURED.md, same section). The app's own connection was never silent longer than 8.4 s, which is why the
  window is 20 s and not 10. Ended engines came back every 41.3 s. A starved read crawls at about 0.05 MB/s: a 99 MB log takes 37 minutes, and only priority cures that.
- **The workaround for a player** on such a PC is turning off "yield CPU to the game". Keeping the engine at Normal is the owner's ruling to make (`processPriority.ts`).

Five engines ended on the owner's PC on 2026-11-22 all failed at `connect`, before the engine's code is involved, so main or Windows was late. Ranked, none proven:
bursts of Normal-priority work on every core (.NET builds matched two); main's event loop stalling alone; the engine answering one request at a time behind a
snapshot; the once-a-minute state write. To tell them apart, log a 1 s timer in main that fires over 1 s late, and an engine turn over 1 s:
main alone is the second, the engine alone the last, both during a build the first.

Not measured: a PC with 8 or 16 GB or 2 cores; the whole app at BelowNormal under a real game's load; a real loot-heavy log; a burst of loot lines.

## Experiments only a real machine settles

The numbers are kept because code and notes cite them. 1, 9, 12, 13, 17 and 18 were run (above).

- **2.** Print V8's longest string and the heap limit in main and a renderer, on an 8 and a 16 GB PC.
- **3.** Sleep the PC during a read, and for hours while live. Look for a failed probe, a dead engine, and whether a new line reaches Combat.
- **4.** Hold the log open without sharing at launch, let go, and time how long until the read starts.
- **5.** With the app live, delete the log and type in game: does the file come back?
- **6.** Put a folder named `eqlog_Test_server.txt` in the Logs folder: it must not be listed.
- **7.** Type `/log off`, then look for a Log key in `eqclient.ini` at once, after zoning and after camping. The same for `/log on`.
- **8.** Read the foreground exe path with the game run normally, as administrator, and from a second install.
- **10.** Log on a network share, go live, drop the adapter. Does the window freeze, and how long does one open block? Again at launch.
- **11.** A Logs folder under a non-ASCII name, and under a path over 260 characters.
- **14.** Fuzz the parser and the fold with changed lines; read stderr for panics and for whether a message quotes the line.
- **15.** For R6: 15 minutes in an empty zone with the game in front gives the line once; alt-tabbed, or during a first read, never.
- **16.** Archive in one build and start the other channel's build during the compress step; compare the file's hash with the record.

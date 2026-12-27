# Log archive ("Summarize and archive log")

Read this before changing the archive, Put back, Refresh, or how archived and live history are joined. What was asked:
[log-archive.md](../../requirements/log-archive.md). Design: `docs/plans/log-archive/`.

## Rules

- Never write to the game log. Never seed a fold with something it works out itself. Combat history loses nothing.
- The switch is the only control: while it is on, a log over 100 MB is archived, one archive per app run, because the
  engine holds the archived lines until it is started again.
- Only emptying the log or moving the whole file is clean. The fold does not look at `PollStats.restarted`.
- Logs are found by `/^eqlog_.+\.txt$/i`, not in subfolders. An archive's name must not match it.
- The archive never pushes `respawn.define`. It reads learned respawns with the op `respawn.history`. The old way swapped
  the live watch list, and the Respawn overlay, the Timers tab and the alerts could see it.
- `tests/e2e/log-archive-trial.mts` (not in the suite) runs the whole flow on a copy of a log.

## Joining the archives with the live log

- What a fresh log cannot know until the game says it again (zone, level) goes in the one table
  `shared/logArchive/carryOver.ts`. The owner asked for "some sort of COMMON CARRY OVER type spot". The live value wins
  once there is one. It is for display and is never seeded into the engine.
- Archived history is joined once and kept per `shapeKey(live)`. A merge rule that tests any other value of the live side
  must widen `shapeKey`. `respawn` and `combo` build theirs from the live state (`ARCHIVED_READS_LIVE`).
- The merged `progression` is not cut to the engine's caps. When it was, 20,000 coin rows hid August to October from the
  XP curve and the Guide. Read a column's start with `floorOf(snap, group)`, never `windowStart`.
- If that merge ever grows too large, totals per archive (each read once more in pieces of 6,000 experience lines) gave
  the same rows in a trial, at about 85 s for 9 pieces.
- Loot from before a log's first zone line names no zone. A login always prints its zone line, so only our own cut makes
  such rows. They get the zone the stretch before ended in, never the zone of the last archived loot row: the player may
  have moved since.
- No archive captures `met` or `chat`. `met` is rebuilt from the other modules; chat is read on demand
  ([chat.md](chat.md)).
- Open: a missing middle ledger can read "complete".

## Several names, one character

- Each name's log is archived alone, one at a time, the other names first (`logArchive/aliasArchive.ts`).
- The move runs inside the second engine's lifetime, right after its read, so the game has seconds to write into the
  moved file and not a minute. Never put the wait for the state files before the length check.
- That engine writes its state files about 70 s in. Wait for any file in its fresh folder, not for "a write after now".
- Compare times only within one name's log and archives. The names overlap in time, and a check across them hides an
  archive for good.
- Put back joins an archive only in front of its own name's log.
- Lists joined across two names are in stretch order, not time order. Counts are exact.

## The files

- The faction ledger is built from the engine's lines, or from the log when anything is in doubt; main's log says which.
- A stash must stay named `<segment id>.buckets.json`: the launch check takes the id from the name and skips stashes
  already placed.
- An archive of a 99 MB log reads it twice (198 MB) and takes 1.2 to 1.3 s. It was four reads and 2.4 to 2.6 s, so more
  than two means a check has gone back to reading the file itself.
- The separate archives stay in main's memory, about 53 MB for the owner's four: the `archived()` readers use them.

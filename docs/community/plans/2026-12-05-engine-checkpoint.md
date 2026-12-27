# The engine checkpoint: a launch resumes the log read

P0 (what the read depends on), P1 (save and restore) and P2 (wired into the launch) are built. P3 and P4 are not started. The rules for changing it:
[areas/engine-and-log.md](../agent/areas/engine-and-log.md), "The fold checkpoint". The code cites the numbers used here (P0 to P2, E1 to E8, A1 to A9, Q1).

## The ask

Owner: "we shouldn't be rereading the entire log if we can help it, for anything, ever". Before, every attach (a launch, a character switched back to, an engine that
restarted) read a log of 99 to 480 MB from the first byte. Reading is cheap (58 ms on 99 MB); 89% of the time is folding the lines into the modules and the combat
engine, and that is what a checkpoint skips.

## Owner answers

- **A1.** Build P0 to P2: "ok".
- **A3.** One full read after every update: "sure 1 full read at launch is fine".
- **A4.** Every fight's full detail is kept: "that's fine, as long as it doesn't go into the archives unless it must". The checkpoint is for the live log only.
- **A5.** "i don't want to lose functionality so whatever makes us not lose".
- **A6.** "start with plain JSON".
- **A7.** Written at the "end of launch, we can't control when someone quits, and when i want to quit i don't want to wait for something to run".
- **A8.** Dev builds check every resume against a full read in the background. Releases do not.
- **A9.** "performance panel; users just want to play EQL and this shouldn't burden them". No message to the player.
- By default (the owner did not object): the fingerprint is sampled (Q1), and a changed setting means one full read at the next launch.

## P0: the key, or what the fold reads besides the log

A checkpoint is used only when all of this is as it was when it was written. Anything else is a full read.

| Input | How it is handled |
| --- | --- |
| The engine's code and all data built into it (spells, mobs, bosses, items, quests) | In the key: SHA-256 of the engine's own program file. Any change to the engine is one full read. Ten of twelve releases changed fold code and all twelve changed the data, so expect one per update |
| Character, server, log path, bucket key, earlier logs of the same character | In the key. A moved install is one full read |
| Time zone | In the key, by name. Summer time is not a change |
| The five define families: alerts, buffTrust, respawn, combo, roster | In the key, one hash each, as they stood before the first byte. The refusal names the family that moved |
| The clock at attach, and the knowledge tables installed at start | Not in the key: the fold being restored into keeps its own |
| Other characters' and archives' buckets in `resist-ledger.json` and `message-overlay.json` | Not in the key: taken from the files as they are that day |
| Answers to knowledge misses, session marks, confirmed sightings, the heartbeat | Not part of a landing checkpoint. P3 would have to handle each |

**Q1, the fingerprint.** The file has only grown: size at least B (the byte the checkpoint stands at), the creation time, and SHA-256 of the first 64 KB, the 64 KB before B
and 16 blocks of 4 KB at places fixed by B. An edit of the same length between the samples is missed. A full hash would catch it and costs 65 to 300 ms on 99 MB. There is no file id,
because Rust's is not stable.

**The file** is `<stateDir>/fold-checkpoint/<name>_<server>.json`: one header line (key, fingerprint, B, event count, length and hash of the body), then one line per part. Without
a `stateDir` nothing is written, so `parity` and the golden tests leave no files. It is removed when its log is gone or unused for 30 days.

## P1: save and restore

- Every module must say how it is saved: `save_state` and `restore_state` are required, and `persist_state!` writes both. A field that cannot be saved does not compile. `keep` names what the
  new fold supplies itself; `shared` names a core two modules hold, which is restored in place so both still hold the same one.
- **The trap the compiler does not catch: a field the published shape leaves out.** Fold state behind `#[serde(skip)]` is lost, so use `output_only` (`persist.rs`). A
  `skip_serializing_if` whose skipped value is not the type's default comes back wrong (a quest step's line count of 1 came back 0), so it may skip only outside a checkpoint
  (`persist::persisting()`).
- `serde_json` needs its `float_roundtrip` feature, or a fight's DPS comes back off in the last digit.
- **The law:** a fold restored at any cut and given the rest must equal the full read, on everything served and on the whole saved state. `fold/tests/checkpoint_resume.rs` holds it over committed
  logs without the knowledge tables, `engined/src/foldsink_checkpoint_tests.rs` with them, the settings and another character's buckets. On a real log:
  `parity <log> --resume-check 10,25,50,75,95,100`.

## P2: the launch

- **E1.** A failed restore leaves a half-replaced world. Build a new sink and read whole; never fold on.
- **E2.** Check in this order before parsing any state: another process's resume marker, the key, the fingerprints, the body's length and hash. A body that parses but holds a wrong index is caught by
  nothing until it is used.
- **E3.** After a failure in a resumed read, delete the checkpoint, drop any write still in flight, and read whole next time.
- **E4.** The line numbers go on from the saved event count, because cursors hold them.
- **E5.** Save only at the landing, before the first heartbeat. Not when a confirmed sighting moved a clock during the read, the path no longer names the same file, nothing new came,
  or, with several logs, an earlier one grew, failed to open, or holds a line as late as the live log's last.
- **E6.** The checkpoint holds this log's buckets only. After a restore the day's seeds go back around them and `StateDir::seeded` runs again, or the next journal record changes rows the disk
  does not have.
- **E7.** The state is written out on the reading thread (0.15 to 0.19 s) and put on disk by another.
- **E8.** The dev check compares the whole state, not only what is served. Reads over several logs are not checked.
- A setting pushed during the read is held and applied after the save (`Resume::catch_up`). The app pushes `buffTrust` again seconds into every read; without this no
  checkpoint was ever kept.
- The archive step does not delete the file. The next attach finds another log, reads whole and overwrites it.

## Measured

| Launch, 80 MB log, 2026-12-15 | Attach to live | Of it |
| --- | --- | --- |
| Full read | 9.3 to 9.6 s | scan 8.1 to 8.4 s, save 0.2 s |
| Resumed, 7 MB new (a day's play) | 2.3 s | restore 0.35 s |
| Resumed, nothing new | 1.3 s | restore 0.35 s, nothing written |

About 1 s of each is the engine's start, the spell data and the seeds. The file is 50 MB, written in 50 to 60 ms. On the 99 MB log of 2026-12-05 it was 50.3 MB: combat 39.5 (every fight's detail),
resist 4.0, combo 1.7, buffs 1.5, loot 1.1. It shrank from 60 MB at 95% of that log; why was not traced. A 480 MB log would take 50 to 60 s in full (worked out, not measured).

## Why the original author took a checkpoint out, and why this one stands

The TypeScript app had one for two days in 2026-08 (`docs/agents-archive.md`, "The fold checkpoint post-mortem").

- It aimed at slow disks, and measuring found none; the cost was the folding. That is what this one skips.
- It shipped switched off until enough checks had passed, and no build ever ran a check. This one is on, falls back to a full read, and checks itself in dev builds.
- It taxed every change to the fold with schemas and version bumps. Here the compiler and the program's own hash do that; the law and the shared cores remain a cost.

An archive segment cannot serve as a checkpoint: it holds what the modules published, and a fold needs their inner state to go on.

## Not started

- **P3: writes at quit and when idle.** The owner chose the landing only (A7). It would save the last 0.7 s and must prove the heartbeat, session marks and an archive made during play.
- **P4: rebuild only the modules a change touched.** It saves about 7 s once per update. The lines must still be parsed (1.2 s of 9), modules feed each other, so the unit is a group, and `gaps`,
  `kills` and `consider` would have to read wiki data when serving instead of while folding.

### Later: postcard + zstd (B1)

A smaller file in a binary format, "as long as we are not sacrificing on too much performance here" (owner). Research:
[the audit](../audits/2026-12-05-checkpoint-binary-format.md). In the way:

- **F1.** postcard reads by position, so every `skip_serializing_if` on saved state (about 175) must stop skipping in a checkpoint. This one fails in silence.
- **F2.** `#[serde(flatten)]` does not work: `GapRow.notice`, `FeedEvent.marks`, progression's `Snap.ledger` and `Snap.crawls`.
- **F3.** `serde_json::Value` fields do not work: `CharacterModule.character` and `.pending`, `ConsiderRow.knowledge`. Store them as JSON text.
- **F4.** The parts are lines of JSON and the signatures name serde_json. A binary form needs a length before each part.
- **F5.** `Details` is written through one struct and read through another; the two field lists must stay in one order.
- **F6.** No trouble from enums, slot layouts, maps with other keys, or numbers that are not finite.
- **F7.** First run every module there and back over the fixtures with the knowledge tables in. F2 and F3 fail loudly; F1 shows as garbage.

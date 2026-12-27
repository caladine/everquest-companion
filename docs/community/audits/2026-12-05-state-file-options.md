# The engine's state files: SQLite, a binary format, or the journal? (2026-12-05)

The owner: "should we be using sqlite or some other small local database format instead? Also why does opening the app cause 23MB of
data, that doesn't make sense?", then "sure look at our options".

**Answer, in force:** keep JSON with a journal of changes beside each file, and never rewrite a file at launch (built 2026-12-05;
how it works and its traps: [areas/engine-and-log.md](../agent/areas/engine-and-log.md), the engine's saved state). Not SQLite.
Not a binary format. Open for later: splitting the archive buckets out.

## Why not the others

Measured on copies of the owner's files (23.1 MB together) with the same 21 minutes of real changes.

| Option | On disk | Written per hour of play | Per launch | Verdict |
| --- | ---: | ---: | ---: | --- |
| JSON + journal, folded in only when big | 23.1 MB + journal | 0.53 MB | under 5 KB | **built** |
| SQLite, WAL | 17.7 to 33.5 MB | 4.4 to 8.8 MB | 0.2 to 8.5 MB | no |
| JSON + zstd | 1.84 MB | journal the same | 1.84 MB when whole | no |
| postcard + zstd | 1.61 MB | journal the same | 1.61 MB when whole | no |
| Archive buckets in a file of their own | 3.0 MB hot + 20.1 written once an archive | 0.5 MB | as built | later, if wanted |

- **SQLite** writes whole 4 KB pages, so it writes 9 to 18 times more. It adds 1.66 MB of C code to the engine and two processes on
  one database. What it would give: one mob's rows in 0.13 ms without holding the ledger, and readers that always see a whole state.
  Look again only if reading one mob at a time becomes the need. Electron's Node has `node:sqlite`, so main needs no native module.
  LMDB and redb write pages too and have no TypeScript reader.
- **Compression** saves little once the files are rarely rewritten. All of the app's readers change, and an older build could not
  read the history. Main could unzip zstd with Node's own zlib; postcard would need a decoder of ours.
- **Packed rows** (tuples and string tables, 8.4 MB) and dropping fields break an older build too.
- **The split** (medium to large, medium risk): 87% of the bytes are archived buckets that never change, and the engine only carries
  the ledger's through. Its attach would read 16.6 MB less. Cost: two files for every reader, a one-time move, and a downgrade that
  copies the buckets back.

## What is in the files

- **`resist-ledger.json`** (19.06 MB, 61,123 rows): one row is one pooled count: mob, spell, family, caster kind and level, mob
  level, debuffs, rank, overchannel, caster classes and ISO week are the key; resists, lands, damage histogram, immune and variable
  are the counts. Key names are 51% of the bytes. `zone`, `firstTs`, `lastTs`, `mobLevelLo` and `mobLevelHi` (29%) are shown
  nowhere, but they are the only record of where and when; do not drop them.
- It grows by about 3,600 rows (1.1 MB) a week of play, because the week is in the key; about 57 MB after a year on one character.
  Joining the weeks past the decay floor saves only 3%.
- **`message-overlay.json`** (4.02 MB, 23,662 messages): the exact text of a landing or wear-off with the spells seen behind it and
  how often. All of it is used. Texts carry mob names, so it grows with new mobs.
- **`spell-resist-cache.json`** (18.27 MB): made from the client's `spells_us.txt` (40.9 MB, 48,299 spells), written once per game
  patch or cache version, read once per launch on a worker (about 110 ms).

## Measured read times

| | File alone | With a 2 MB journal | At half the file |
| --- | ---: | ---: | ---: |
| ledger (main, on a worker) | 89 ms | 143 ms | 237 ms |
| overlay (main, holds the thread) | 26 ms | 64 ms | 65 ms |

Most of the extra is the fingerprint of the 19 MB file (56 to 63 ms). Every reader pays it, which is why a journal is folded in at
4 MiB at the latest. The engine parses the ledger in 70 ms and the overlay in 13.

## Found on the way

- Main reads the resist ledger once per run, 10 s after the log is read, so what a session learned reaches the mob page and the con
  card at the next launch.

## Measure again

The scripts are text files in `2026-12-05-state-file-options/`; run them on copies of a profile (Node 24).

- `anatomy.mjs <dir>`, `anatomy2.mjs`, `anatomy3.mjs`: structure and fields. `shrink.mjs <dir> <out>`: packed and zstd sizes.
- `journal.mjs <dir>`, `firstdiff.mjs <dir>`: a journal's records, and the first record against the file.
- `sqlite-sim.mjs <dir with file + journal> <out>`: the same records through the journal and through SQLite.
- `replay-cost.mts <dir> <out>`, with `node --import tsx` from a work tree (fix its `file:///` import).
- The Rust bench: copy the `rbench-*` files into a scratch crate (`src/lib.rs`, `src/main.rs`, `src/bin/size_*.rs`), build with its own
  `CARGO_TARGET_DIR`, run `sfo-bench <dir>`, delete the target folder after. Raw figures: `results.md` there.
